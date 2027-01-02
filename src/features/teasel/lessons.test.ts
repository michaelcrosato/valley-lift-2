/** Half a radio, a girl who takes people at their word, and another one who answers with the sun. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation } from '#kernel/index.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { findPerson } from '#features/people/api.ts';
import { Radio } from '#features/radio/api.ts';
import { said, Talk } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Teasel } from './api.ts';
import { signOf } from './lessons.ts';
import { flash, roundOf, UNIT, type Sign } from './mirror.ts';
import site from './site.json' with { type: 'json' };

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** What somebody with a pencil writes down: dots and dashes, and a space wherever it stays dark for longer. */
const read = (sign: Sign): string => {
  const step = 0.01;
  let out = '';
  let lasts = 0;
  let on = false;
  for (let t = 0; t < roundOf(sign); t += step) {
    const now = flash(t, sign) > 0.02;
    if (now === on) {
      lasts += step;
      continue;
    }
    if (on) out += lasts > 2 * UNIT ? '-' : '.';
    else if (lasts > 2 * UNIT) out += ' ';
    on = now;
    lasts = step;
  }
  return out;
};

describe('what the mirror says', () => {
  it('can be looked up in any book', () => {
    expect(['S', 'O', 'V'].map((s) => read(s as Sign))).toEqual(['...', '---', '...-']);
    expect(read('OVER')).toBe('--- ...- . .-.');
    expect(read('OSER')).toBe('--- ... . .-.');
    expect(read('TILDA')).toBe('- .. .-.. -.. .-');
    for (const s of ['OVER', 'TILDA'] as const) expect(roundOf(s)).toBeLessThan(17);
  });
});

/** They have had half a radio since breakfast, and you are up there where you can see their window. */
const lessons = async (): Promise<{
  readonly sim: Simulation;
  /** Until somebody asks, and then this is the answer. Gives back what the mirror said. */
  readonly answer: (question: string, id: string | null) => Sign;
  /** You land on the green, stay until this has been said, and go up again. */
  readonly visit: (until: string) => void;
}> => {
  const sim = await startSim(features);
  storySoFar(sim, 9);
  sim.advance(10);
  const { world } = sim;
  const { told } = world.state(Talk);
  for (const id of ['teasel.hello', 'teasel.smoke', 'teasel.brother.flour', 'teasel.call', 'teasel.map'])
    told[id] = { at: world.time };
  Object.assign(world.state(Teasel), { found: world.time, visits: 1, hears: world.time });
  const up = (): void => hoverAt(sim, site.x + 420, site.z + 330, 95, -1);
  const wait = (seconds: number, done: () => boolean): boolean => {
    for (let t = 0; t < seconds && !done(); t += 0.5) sim.advance(0.5);
    return done();
  };
  up();
  return {
    sim,
    answer(question, id) {
      const asked = (): boolean => world.state(Radio).question?.id === question;
      expect(wait(260, asked), question).toBe(true);
      const { sign } = world.state(Teasel).seen;
      if (id === null) wait(40, () => !asked());
      else sim.send('radio:answer', { answer: id });
      sim.advance(1);
      return sign;
    },
    visit(until) {
      hoverAt(sim, site.x, site.z, 1.5, 0);
      sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: -0.3 });
      expect(wait(90, said(until).bind(null, world)), until).toBe(true);
      sim.advance(20);
      sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
      up();
    },
  };
};

describe('nobody', () => {
  it('learns four letters, a word and a name', async () => {
    const { sim, answer, visit } = await lessons();
    const { world } = sim;
    expect(signOf(world)).toBe('S');
    expect(answer('teasel.nobody.o', 'long')).toBe('O');
    // She has left out the long one, and you say so.
    expect(answer('teasel.nobody.v', 'none')).toBe('S');
    expect(said('teasel.v.none')(world)).toBe(true);
    sim.advance(2);
    expect(world.state(Teasel).seen.sign).toBe('V');
    // Read wrong the first time.
    expect(answer('teasel.nobody.word', 'oser')).toBe('OVER');
    expect(said('teasel.word.count')(world)).toBe(true);
    expect(answer('teasel.nobody.word', 'over')).toBe('OVER');
    expect(said('teasel.word.over')(world)).toBe(true);
    sim.advance(60);
    visit('teasel.breakfast');
    expect(findPerson(world, 'luka')).toBeDefined();
    expect(answer('teasel.nobody.name', 'tilda')).toBe('TILDA');
    expect(said('teasel.name.tilda')(world)).toBe(true);
  }, 120_000);

  it('forgets the long one for good if you never mention it', async () => {
    const { sim, answer, visit } = await lessons();
    const { world } = sim;
    expect(answer('teasel.nobody.o', 'short')).toBe('O');
    // So she is asked for it again.
    expect(answer('teasel.nobody.o', 'long')).toBe('O');
    expect(answer('teasel.nobody.v', 'long')).toBe('S');
    expect(answer('teasel.nobody.word', 'over')).toBe('OSER');
    sim.advance(60);
    expect(signOf(world)).toBe('OSER');
    visit('teasel.breakfast.dare');
    expect(said('teasel.breakfast')(world)).toBe(false);
  }, 120_000);

  it('gets it right after all if you say what you see', async () => {
    const { sim, answer } = await lessons();
    const { world } = sim;
    answer('teasel.nobody.o', null);
    expect(said('teasel.o.silence')(world)).toBe(true);
    answer('teasel.nobody.o', 'long');
    answer('teasel.nobody.v', 'long');
    expect(answer('teasel.nobody.word', 'oser')).toBe('OSER');
    expect(answer('teasel.nobody.word', 'over')).toBe('OVER');
  }, 120_000);
});
