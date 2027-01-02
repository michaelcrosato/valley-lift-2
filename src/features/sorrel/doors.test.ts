import { describe, expect, it } from 'vitest';
import type { World } from '#kernel/index.ts';
import type { Mixer } from '#audio/mixer.ts';
import type { Place, Spot } from '#features/places/api.ts';
import { DoorSounds } from './audio/doors.ts';

/** What is heard of one door in so many seconds, if somebody stands in it as `through` says. */
const listen = (through: (t: number) => boolean, seconds: number, away = 10): string[] => {
  const spot: Spot = { x: 0, z: 0, turn: 0, door: { x: 0, z: 3 } };
  const place = { id: 'here', x: 0, z: 0, heading: 0, spots: { in: spot } } as unknown as Place;
  let t = 0;
  const heard: string[] = [];
  const mix = {
    ear: { x: away, y: 2, z: 3 },
    shot: (name: unknown) => void heard.push(`${String(name)} ${t.toFixed(1)}`),
  };
  const world = { use: () => ({ height: () => 0 }) } as unknown as World;
  const doors = new DoorSounds(place, () => through(t));
  for (let i = 0; i < seconds * 60; i++) {
    t = i / 60;
    doors.frame(world, 1 / 60, mix as unknown as Mixer, (name) => name as unknown as AudioBuffer);
  }
  return heard;
};

describe('a front door', () => {
  it('is heard once when it opens, and once more when it has fallen shut', () => {
    const heard = listen((t) => t > 1 && t < 3, 8);
    expect(heard.map((h) => h.split(' ')[0])).toEqual(['opens', 'shuts']);
    const [open, shut] = heard.map((h) => Number(h.split(' ')[1]));
    expect(open).toBeLessThan(1.3);
    expect(shut).toBeGreaterThan(3.8);
    expect(shut).toBeLessThan(4.4);
  });

  it('does not fall shut between two who go through one after the other', () => {
    expect(listen((t) => (t > 1 && t < 3) || (t > 3.5 && t < 5), 8)).toHaveLength(2);
  });

  it('is not heard for having been open when the game began, or from the other end of the town', () => {
    expect(listen((t) => t < 2, 1.5)).toEqual([]);
    expect(listen((t) => t > 1 && t < 3, 8, 200)).toEqual([]);
  });
});
