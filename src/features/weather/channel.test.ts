import { describe, expect, it } from 'vitest';
import { channelAt, type Channel } from './channel.ts';

const look = (height: (x: number, z: number) => number, y = 20): Channel =>
  channelAt({ x: 0, z: 0, closed: 0, wall: 0 }, height, 0, y, 0);
/** Degrees between two lines, whichever way each of them points. */
const apart = (c: Channel, heading: number): number => {
  const along = Math.abs(c.x * Math.sin(heading) - c.z * Math.cos(heading));
  return (Math.acos(Math.min(along, 1)) * 180) / Math.PI;
};
/** Walls that begin this far from the middle and rise one metre in every metre. */
const canyon =
  (heading: number, half: number) =>
  (x: number, z: number): number =>
    Math.max(0, Math.abs(x * Math.cos(heading) + z * Math.sin(heading)) - half);

describe('how the land steers the wind', () => {
  it('leads it along a canyon, whichever way that runs', () => {
    for (const heading of [0, 0.4, 0.8, 1.3, 2, 2.9]) {
      const c = look(canyon(heading, 25));
      expect(c.closed).toBeGreaterThan(0.85);
      expect(apart(c, heading)).toBeLessThan(6);
    }
  });

  it('does so less the wider the valley, and not at all on a plain', () => {
    const closed = [130, 160, 190, 220].map((half) => look(canyon(0.8, half)).closed);
    for (let i = 1; i < closed.length; i++) expect(closed[i]).toBeLessThan(closed[i - 1]!);
    expect(look(() => 0).closed).toBe(0);
  });

  it('needs two walls: one hillside turns nothing', () => {
    expect(look((x) => Math.max(0, x - 20)).closed).toBeLessThan(0.02);
  });

  it('has no way to lead it in a bowl', () => {
    expect(look((x, z) => Math.max(0, Math.hypot(x, z) - 25)).closed).toBeLessThan(0.02);
  });

  it('knows how close the rock is', () => {
    expect(look(canyon(0, 300)).wall).toBe(0);
    expect(look(canyon(0, 0)).wall).toBeGreaterThan(0.9);
  });
});
