import { describe, expect, it } from 'vitest';
import { Air, reading } from './ui/air.ts';
import type { Urgency } from './api.ts';

const radio = (): {
  air: Air;
  say: (line: string, urgency?: Urgency) => void;
  listen: (seconds: number) => string[];
} => {
  const air = new Air((line) => line);
  let last = -1;
  return {
    air,
    say: (line, urgency = 'next') => air.say({ who: 'dagny', line, params: {}, urgency }),
    /** What starts being said in the next so many seconds. */
    listen(seconds) {
      const heard: string[] = [];
      for (let t = 0; t < seconds; t += 1 / 30) {
        air.frame(1 / 30);
        const { value } = air.now;
        if (value && value.key !== last) heard.push(value.text);
        last = value?.key ?? last;
      }
      return heard;
    },
  };
};

describe('the radio', () => {
  it('says one thing at a time, in order, and leaves each up long enough to read', () => {
    const { air, say, listen } = radio();
    say('one');
    say('two');
    expect(listen(1)).toEqual(['one']);
    expect(air.left).toBeGreaterThan(0);
    expect(listen(1.2)).toEqual([]);
    expect(listen(3)).toEqual(['two']);
    expect(reading('x'.repeat(140))).toBeGreaterThan(8);
  });

  it('lets a warning cut in, and carries on with what was waiting', () => {
    const { say, listen } = radio();
    say('one');
    say('two');
    listen(0.5);
    say('look out', 'now');
    expect(listen(8)).toEqual(['look out', 'two']);
  });

  it('drops small talk that something better has kept waiting', () => {
    const { say, listen } = radio();
    say('nice weather', 'chat');
    say('one');
    say('two');
    say('three');
    expect(listen(20)).toEqual(['one', 'two', 'three']);
    say('nice weather', 'chat');
    expect(listen(4)).toEqual(['nice weather']);
  });

  it('keeps a question up until it is answered, and lets only a warning interrupt', () => {
    const { air, say, listen } = radio();
    const q = { who: 'dagny', line: 'what are you carrying?', params: {} };
    say(q.line, 'now');
    air.hold(q);
    const { key } = air.open.value!;
    expect(listen(1)).toEqual([q.line]);
    // The same line on the screen, so it does not jump when the voice stops.
    expect(air.now.value?.key).toBe(key);
    say('by the way');
    expect(listen(6)).toEqual([]);
    expect(air.now.value).toBeUndefined();
    expect(air.open.value?.text).toBe(q.line);
    say('look out', 'now');
    expect(listen(6)).toEqual(['look out']);
    expect(air.open.value?.text).toBe(q.line);
    air.hold(undefined);
    expect(listen(4)).toEqual(['by the way']);
  });

  it('forgets everything when another game is loaded', () => {
    const { air, say, listen } = radio();
    say('one');
    say('two');
    listen(1);
    air.clear();
    expect(air.now.value).toBeUndefined();
    expect(listen(5)).toEqual([]);
  });
});
