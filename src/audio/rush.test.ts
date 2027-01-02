import { describe, expect, it } from 'vitest';
import { vec3, type Vec3 } from '#kernel/index.ts';
import { detour, type Mixer, type Shot } from './mixer.ts';
import { Rush, type Upright } from './rush.ts';

interface Heard {
  /** Where the ear was when it began. */
  readonly z: number;
  readonly at: Vec3;
  readonly gain: number;
}
/** Goes north at this speed, looking sixty times a second, and writes down what is heard. */
const pass = (
  things: readonly Upright[],
  speed: number,
  o: { height?: number; seconds?: number } = {},
): Heard[] => {
  const ear = vec3(0, o.height ?? 5, 0);
  const heard: Heard[] = [];
  const mix = {
    ear,
    shot: (_: AudioBuffer, s: Shot) => void heard.push({ z: ear.z, at: { ...s.at! }, gain: s.gain! }),
  } as unknown as Mixer;
  const rush = new Rush(mix, {} as AudioBuffer, { reach: 14 });
  for (let i = 0; i < (o.seconds ?? 6) * 60; i++) {
    rush.frame(1 / 60, (x, z, reach) => things.filter((t) => Math.hypot(t.x - x, t.z - z) < reach));
    ear.z -= speed / 60;
  }
  return heard;
};
const tree = (x: number, z: number): Upright => ({ x, z, top: 20, wide: 1 });

describe('things you go past', () => {
  it('are heard once each, a moment before they are beside you', () => {
    const row = Array.from({ length: 8 }, (_, i) => tree(5, -20 - i * 15));
    const heard = pass(row, 30);
    expect(heard.map((h) => h.at.z)).toEqual(row.map((t) => t.z));
    for (const h of heard) {
      const seconds = (h.z - h.at.z) / 30;
      expect(seconds).toBeGreaterThan(0.05);
      expect(seconds).toBeLessThan(0.2);
    }
  });

  it('are heard on both sides at once', () => {
    expect(
      pass([tree(5, -30), tree(-6, -30)], 30)
        .map((h) => Math.sign(h.at.x))
        .sort(),
    ).toEqual([-1, 1]);
  });

  it('are louder the closer they are and the faster you go', () => {
    const [close] = pass([tree(4, -30)], 30);
    const [far] = pass([tree(11, -30)], 30);
    const [slow] = pass([tree(4, -30)], 14);
    expect(close!.gain).toBeGreaterThan(1.5 * far!.gain);
    expect(close!.gain).toBeGreaterThan(1.5 * slow!.gain);
  });

  it('are not heard from above them, at a walk, or when the picture cuts to somewhere else', () => {
    expect(pass([tree(5, -30)], 30, { height: 30 })).toHaveLength(0);
    expect(pass([tree(5, -8)], 3)).toHaveLength(0);
    expect(pass([tree(5, -300)], 60 * 500, { seconds: 0.1 })).toHaveLength(0);
  });
});

describe('the way round by the ground', () => {
  it('is no longer at ground level and longer the higher both are', () => {
    const away = (from: number, to: number): number => detour(vec3(0, from, 0), vec3(15, to, 0), 0);
    expect(away(0, 6)).toBeCloseTo(0);
    let last = 0;
    for (const h of [1, 3, 8, 20, 60]) {
      expect(away(h, h + 4)).toBeGreaterThan(last);
      last = away(h, h + 4);
    }
    // Under the ground is on it.
    expect(away(-3, 6)).toBeCloseTo(0);
  });
});
