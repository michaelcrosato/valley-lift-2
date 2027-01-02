import { describe, expect, it } from 'vitest';
import { Air, reading } from './ui/air.ts';
import type { Urgency } from './api.ts';

const radio = (): {
  air: Air;
  say: (line: string, urgency?: Urgency, behind?: string) => void;
  listen: (seconds: number) => string[];
} => {
  const air = new Air((line) => line);
  let last = -1;
  return {
    air,
    say: (line, urgency = 'next', behind) =>
      air.say({ who: 'dagny', line, params: {}, urgency, ...(behind !== undefined && { behind }) }),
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

  it('keeps together what belongs together, whatever else is waiting', () => {
    const { say, listen } = radio();
    say('a story');
    say('its end', 'next', 'a story');
    say('something else');
    listen(0.5);
    // Somebody cuts in, and has more than one thing to say. Somebody else has an answer to it.
    say('look out', 'now');
    say('a wire', 'now', 'look out');
    say('what wire?', 'next', 'a wire');
    expect(listen(20)).toEqual(['look out', 'a wire', 'what wire?', 'its end', 'something else']);
    // Small talk that has begun is not torn apart either.
    say('nice weather', 'chat');
    say('for ducks', 'chat', 'nice weather');
    listen(0.5);
    say('news');
    expect(listen(8)).toEqual(['for ducks', 'news']);
  });

  it('hears what comes of an answer before anything the question had interrupted', () => {
    const { air, say, listen } = radio();
    say('a story');
    say('its end', 'next', 'a story');
    listen(0.5);
    say('who are you?', 'now');
    air.hold({ who: 'ylva', line: 'who are you?', params: {} });
    listen(4);
    air.hold(undefined);
    say('never heard of you', 'next', 'who are you?');
    say('nor has anybody', 'next', 'never heard of you');
    // Not in the same breath as the answer.
    expect(listen(0.3)).toEqual([]);
    expect(listen(10)).toEqual(['never heard of you', 'nor has anybody', 'its end']);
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

  it('can be read again afterwards: what was on the air, and what you said back', () => {
    const { air, say, listen } = radio();
    const read = (): string[] => air.heard.value.map((h) => `${h.who ?? 'you'}: ${h.line}`);
    say('nice weather', 'chat');
    say('one');
    listen(0.5);
    // Cut short after half a second, and there all the same. The weather was never mentioned.
    say('look out', 'now');
    listen(6);
    expect(read()).toEqual(['dagny: one', 'dagny: look out']);
    const q = { who: 'ylva', line: 'who are you?', params: {} };
    air.say({ ...q, urgency: 'now' });
    listen(1);
    air.reply('a friend', q);
    expect(read().slice(-2)).toEqual(['ylva: who are you?', 'you: a friend']);
    // Asked before the game was loaded, and answered after it.
    air.clear();
    expect(read()).toEqual([]);
    air.reply('a friend', q);
    expect(read()).toEqual(['ylva: who are you?', 'you: a friend']);
    // It does not grow for ever.
    for (let i = 0; i < 60; i++) say(`line ${i}`);
    listen(400);
    expect(read()).toHaveLength(40);
    expect(read().at(-1)).toBe('dagny: line 59');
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
