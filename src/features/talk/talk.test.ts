import { describe, expect, it } from 'vitest';
import { defineSim, Simulation, type ContentEntry } from '#kernel/index.ts';
import radio from '#features/radio/sim.ts';
import { Radio } from '#features/radio/api.ts';
import { answered, remark, said, SILENCES, unsaid } from './api.ts';
import talk from './sim.ts';

declare module '#kernel/events.ts' {
  interface GameEvents {
    'talk-test:rain': { hard: boolean; place: string };
  }
}

const start = async (
  ...content: ContentEntry[]
): Promise<{ sim: Simulation; rain: (hard?: boolean, place?: string) => string[]; heard: string[] }> => {
  const sim = await Simulation.create({
    features: [radio, talk, defineSim({ id: 'content', content })],
    env: { asset: () => Promise.reject(new Error('none')) },
    seed: 3,
  });
  const heard: string[] = [];
  sim.listen((e) => {
    if (e.type === 'radio:say') heard.push(`${e.data.who}: ${e.data.line}`);
    if (e.type === 'radio:hush') heard.push('hush');
  });
  return {
    sim,
    heard,
    rain(hard = false, place = 'Sorrel') {
      heard.length = 0;
      sim.world.emit('talk-test:rain', { hard, place });
      sim.advance(0.1);
      return [...heard];
    },
  };
};
const on = 'talk-test:rain';

describe('remarks', () => {
  it('says the one that knows the most about the moment, once for each person who has something to say', async () => {
    const { rain } = await start(
      remark('a.rain', { on, who: 'ada' }),
      remark('a.rain.hard', { on, who: 'ada', when: [(_, e) => e.hard] }),
      remark('b.rain', { on, who: 'bo' }),
    );
    expect(rain()).toEqual(['ada: a.rain', 'bo: b.rain']);
    expect(rain(true)).toEqual(['ada: a.rain.hard', 'bo: b.rain']);
  });

  it('puts it another way each time, and has used all of them before one comes again', async () => {
    const { rain } = await start(remark('a', { on, who: 'ada', ways: 3 }));
    const lines = Array.from({ length: 39 }, () => rain()[0]!);
    for (let i = 0; i < lines.length; i += 3)
      expect(new Set(lines.slice(i, i + 3))).toEqual(new Set(['ada: a.1', 'ada: a.2', 'ada: a.3']));
    lines.forEach((l, i) => i > 0 && expect(l).not.toBe(lines[i - 1]));
  });

  it('does not begin anew with what was heard just now', async () => {
    const { rain } = await start(remark('a', { on, who: 'ada', ways: 7 }));
    const lines = Array.from({ length: 70 }, () => rain()[0]!);
    const apart = lines.map((l, i) => i - lines.lastIndexOf(l, i - 1)).slice(7);
    expect(Math.min(...apart)).toBeGreaterThan(3);
  });

  it('says some things once ever, once for each place, or not again for a while', async () => {
    const { rain, sim } = await start(
      remark('ever', { on, who: 'ada', once: true }),
      remark('each', { on, who: 'bo', once: (_, e) => e.place }),
      remark('often', { on, who: 'cy', every: 5 }),
    );
    expect(rain()).toEqual(['ada: ever', 'bo: each', 'cy: often']);
    expect(rain()).toEqual([]);
    expect(rain(false, 'Comfrey')).toEqual(['bo: each']);
    sim.advance(5);
    expect(rain(false, 'Comfrey')).toEqual(['cy: often']);
  });

  it('lets only one of those speak who would say the same in other words, for a minute', async () => {
    const { rain, sim } = await start(
      remark('slower', { on, who: 'ada', topic: 'slow down', when: [(_, e) => e.hard] }),
      remark('slow', { on, who: 'bo', topic: 'slow down', when: [(_, e) => !e.hard] }),
      remark('nice', { on, who: 'cy' }),
    );
    expect(rain(true)).toEqual(['ada: slower', 'cy: nice']);
    sim.advance(20);
    expect(rain()).toEqual(['cy: nice']);
    sim.advance(45);
    expect(rain()).toEqual(['bo: slow', 'cy: nice']);
  });

  it('waits when told to, and tells an exchange in order', async () => {
    const { rain, sim, heard } = await start(
      remark('long', { on, who: ['ada', 'bo', 'ada'], when: [(_, e) => e.hard], after: 2 }),
      remark('short', { on, who: 'ada' }),
    );
    expect(rain(true)).toEqual([]);
    sim.advance(1);
    expect(heard).toEqual([]);
    sim.advance(1.3);
    expect(heard).toEqual(['ada: long.1', 'bo: long.2', 'ada: long.3']);
  });

  it('says what belongs to a line right behind it: the rest of an exchange, a reply, what comes of an answer', async () => {
    const { rain, sim } = await start(
      remark('alarm', { on, who: ['ada', 'bo'], urgency: 'now' }),
      remark('reply', { on: 'radio:say', who: 'cy', when: [(_, e) => e.line === 'alarm.2'] }),
      remark('later', { on: 'radio:say', who: 'di', when: [(_, e) => e.line === 'alarm.2'], after: 1 }),
      remark('ask', { on, who: 'eve', when: [(_, e) => e.hard], ask: { answers: ['yes'], seconds: 3 } }),
      remark('so', { on: 'radio:answered', who: 'eve', when: [answered('ask')] }),
    );
    const how: string[] = [];
    sim.listen((e) => {
      if (e.type === 'radio:say') how.push(`${e.data.line} < ${e.data.behind ?? ''}`);
    });
    rain(true);
    sim.advance(4);
    expect(how).toEqual([
      'alarm.1 < ',
      'alarm.2 < alarm.1',
      'ask < ',
      'reply < alarm.2',
      'later < ',
      'so < ask',
    ]);
  });

  it('lets somebody keep quiet for a while, except to shout a warning', async () => {
    let hiding = true;
    const { rain } = await start(
      remark('chatter', { on, who: 'ada' }),
      remark('secret.word', { on, who: 'bo' }),
      remark('careful', { on, who: 'cy', urgency: 'now' }),
      ...['ada', 'bo', 'cy'].map((who) => SILENCES.entry(who, { who, when: () => hiding, but: 'secret.' })),
    );
    expect(rain()).toEqual(['bo: secret.word', 'cy: careful']);
    hiding = false;
    expect(rain()).toEqual(['ada: chatter', 'bo: secret.word', 'cy: careful']);
  });

  it('forgets what was waiting when something drowns it out', async () => {
    const { rain, sim, heard } = await start(
      remark('calm', { on, who: 'ada', after: 3 }),
      remark('flood', { on, who: 'ada', when: [(_, e) => e.hard], hush: true, after: 1 }),
    );
    rain();
    expect(rain(true)).toEqual(['hush']);
    sim.advance(5);
    expect(heard).toEqual(['hush', 'ada: flood']);
  });

  it('remembers what was said, for later remarks to build on', async () => {
    const { rain } = await start(
      remark('hello', { on, who: 'ada', when: [unsaid('hello')] }),
      remark('again', { on, who: 'ada', when: [said('hello')] }),
    );
    expect([rain(), rain(), rain()].flat()).toEqual(['ada: hello', 'ada: again', 'ada: again']);
  });
});

describe('questions', () => {
  const hail = remark('hail', { on, who: 'ada', ask: { answers: ['yes', 'no'], seconds: 4 } });
  const replies = [
    remark('good', { on: 'radio:answered', who: 'ada', when: [answered('hail', 'yes')] }),
    remark('bad', { on: 'radio:answered', who: 'ada', when: [answered('hail', 'no')] }),
    remark('rude', { on: 'radio:answered', who: 'ada', when: [answered('hail')] }),
  ];

  it('waits for an answer and hears it', async () => {
    const { rain, sim, heard } = await start(hail, ...replies);
    expect(rain()).toEqual(['ada: hail']);
    expect(sim.world.state(Radio).question).toMatchObject({
      id: 'hail',
      answers: [
        { id: 'yes', text: 'hail.yes' },
        { id: 'no', text: 'hail.no' },
      ],
    });
    sim.send('radio:answer', { answer: 'maybe' });
    sim.advance(0.5);
    expect(sim.world.state(Radio).question).not.toBeNull();
    sim.send('radio:answer', { answer: 'no' });
    sim.advance(0.5);
    expect(sim.world.state(Radio).question).toBeNull();
    expect(heard).toEqual(['ada: hail', 'ada: bad']);
  });

  it('takes silence for an answer', async () => {
    const { rain, sim, heard } = await start(hail, ...replies);
    rain();
    sim.advance(5);
    expect(sim.world.state(Radio).question).toBeNull();
    expect(heard).toEqual(['ada: hail', 'ada: rude']);
  });
});
