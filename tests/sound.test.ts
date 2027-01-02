/** Listens to every sound the game makes, as far as arithmetic can listen. */
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { clicks } from '#audio/clicks.ts';
import { loudest, RATE, strength, type Samples } from '#audio/dsp.ts';
import type { AudioFeature } from '#audio/feature.ts';
import { rotorSounds } from '#audio/rotor.ts';
import { murmur } from '#audio/voice.ts';
import { HERON } from '#features/heron/numbers.ts';

const sounds = new Map<string, Samples>();

beforeAll(async () => {
  const dir = join(import.meta.dirname, '../src/features');
  const add = (name: string, made: Samples | readonly Samples[]): void => {
    if (made instanceof Float32Array) sounds.set(name, made);
    else for (const [i, one] of made.entries()) sounds.set(`${name} ${i}`, one);
  };
  for (const id of await readdir(dir)) {
    const file = join(dir, id, 'audio.ts');
    if (!existsSync(file)) continue;
    const { default: feature } = (await import(file)) as { default: AudioFeature };
    for (const [name, make] of Object.entries(feature.sounds ?? {})) add(`${id}: ${name}`, make());
  }
  for (const [name, make] of Object.entries(clicks)) add(`menu: ${name}`, make());
}, 60_000);

describe('every sound', () => {
  it('can be heard, is not too loud, and never clicks where its end meets its beginning', () => {
    expect(sounds.size).toBeGreaterThan(25);
    for (const [name, x] of sounds) {
      expect(x.length / RATE, `${name} length`).toBeGreaterThan(0.01);
      expect(Number.isFinite(x.reduce((a, v) => a + v, 0)), `${name} is made of numbers`).toBe(true);
      expect(loudest(x), `${name} peak`).toBeLessThanOrEqual(1);
      expect(strength(x), `${name} loudness`).toBeGreaterThan(0.002);
      let step = 0;
      for (let i = 1; i < x.length; i++) step = Math.max(step, Math.abs(x[i]! - x[i - 1]!));
      expect(Math.abs(x[0]! - x.at(-1)!), `${name} seam`).toBeLessThanOrEqual(step * 1.05);
    }
  });
});

describe('the rotor', () => {
  it('beats once for every blade that passes', () => {
    const turns = HERON.rotor.speed / (2 * Math.PI);
    const { thump } = rotorSounds({
      turns,
      blades: HERON.rotor.blades,
      tailTurns: HERON.tail.gearing,
      tailBlades: 2,
      seed: 3,
    });
    // How much of the loudness comes and goes at a given rate.
    const pulse = (hertz: number): number => {
      let re = 0;
      let im = 0;
      for (let i = 0; i < thump.length; i++) {
        const a = (2 * Math.PI * hertz * i) / RATE;
        re += Math.abs(thump[i]!) * Math.cos(a);
        im += Math.abs(thump[i]!) * Math.sin(a);
      }
      return Math.hypot(re, im) / thump.length;
    };
    const beat = turns * HERON.rotor.blades;
    expect(beat).toBeGreaterThan(18);
    expect(beat).toBeLessThan(22);
    for (const other of [beat * 0.5, beat * 0.75, beat * 1.25, beat * 1.5])
      expect(pulse(beat)).toBeGreaterThan(pulse(other) * 4);
  });
});

describe('the voice on the radio', () => {
  it.each([
    ['English', 'Good. They’re loading you now. Start her up.'],
    ['German', 'Gut. Sie werden gerade beladen. Lassen Sie sie an.'],
    ['Russian', 'Хорошо. Вас уже грузят. Запускай.'],
    ['Japanese', 'よし、積み込み中だ。エンジンをかけろ。'],
    ['Arabic', 'جيد. إنهم يحمّلون الآن. شغّلها.'],
  ])('murmurs along in %s and keeps to its time', (_, line) => {
    const x = murmur(line, { pitch: 190, pace: 1, seed: 4 }, 3);
    expect(x.length / RATE).toBeLessThanOrEqual(3);
    expect(x.length / RATE).toBeGreaterThan(0.5);
    expect(strength(x)).toBeGreaterThan(0.01);
    expect(loudest(x)).toBeLessThanOrEqual(1);
    expect(Math.abs(x[0]!)).toBeLessThan(0.02);
    expect(Math.abs(x.at(-1)!)).toBeLessThan(0.02);
  });
});
