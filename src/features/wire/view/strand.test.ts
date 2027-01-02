/** The wire as it is drawn. Nobody can fly into it, but everybody can see when it is wrong. */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { vec3, type Vec3 } from '#kernel/index.ts';
import { sagOf } from '../paying.ts';
import { Strand, type Around } from './strand.ts';

const air = (x: number, floor: Around['floor'] = () => 0): Around => ({
  floor,
  wind: (out) => void Object.assign(out, { x, y: 0, z: 0 }),
  wash: (out) => void Object.assign(out, { x: 0, z: 0 }),
});
const play = (
  s: Strand,
  seconds: number,
  a: Vec3 | undefined,
  b: Vec3 | undefined,
  long: number,
  o: Around,
  dt = 1 / 60,
): void => {
  for (let t = 0; t < seconds; t += dt) s.frame(dt, a, b, long, o);
};
const lengthOf = ({ points }: Strand): number =>
  points.reduce((sum, p, i) => sum + (i > 0 ? p.distanceTo(points[i - 1]!) : 0), 0);
const lowest = ({ points }: Strand): Vector3 => points.reduce((a, b) => (b.y < a.y ? b : a));
const copy = ({ points }: Strand): Vector3[] => points.map((p) => p.clone());
const moved = (s: Strand, was: readonly Vector3[]): number =>
  Math.max(...s.points.map((p, i) => p.distanceTo(was[i]!)));

const [one, other] = [vec3(0, 60, 0), vec3(0, 60, 66)];

describe('the wire over the gap', () => {
  it('hangs as deep as its length says, and is quiet', () => {
    const s = new Strand();
    const o = air(0);
    s.lay(one, other, 66.2, o);
    play(s, 5, one, other, 66.2, o);
    expect(60 - lowest(s).y).toBeCloseTo(sagOf(66.2, 66), 1);
    const was = copy(s);
    play(s, 1, one, other, 66.2, o);
    expect(moved(s, was)).toBeLessThan(0.01);
  });

  it('swings out in the wind of the gorge, but not far', () => {
    const s = new Strand();
    const o = air(10);
    s.lay(one, other, 66.2, o);
    play(s, 8, one, other, 66.2, o);
    const out = Math.max(...s.points.map((p) => p.x));
    expect(out).toBeGreaterThan(0.1);
    expect(out).toBeLessThan(1.5);
  });

  it('hangs down on either side where something has gone through it', () => {
    const s = new Strand();
    const o = air(0);
    s.lay(one, other, 66.2, o);
    s.tear(vec3(0, 59, 30));
    play(s, 60, one, other, 66.2, o);
    const [a, b] = s.pieces;
    expect(s.pieces.length).toBe(2);
    expect(a!.length + b!.length).toBe(s.points.length);
    // Each half hangs from its own arm, is as long as it was, and is nearly done with swinging.
    expect(a![0]!.z).toBe(0);
    expect(b!.at(-1)!.z).toBe(66);
    expect(Math.abs(a!.at(-1)!.y - 30)).toBeLessThan(3);
    expect(Math.abs(b![0]!.y - 24)).toBeLessThan(3);
    expect(Math.max(...a!.map((p) => Math.abs(p.z)))).toBeLessThan(4);
  });

  it('neither stretches nor bursts, however slow the machine that draws it', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 20, 1 / 4]) {
      const s = new Strand();
      const o = air(12);
      s.lay(one, other, 95, o);
      play(s, 20, one, other, 95, o, dt);
      expect(lengthOf(s)).toBeGreaterThan(92);
      expect(lengthOf(s)).toBeLessThan(98);
      expect(lowest(s).y).toBeGreaterThan(20);
      expect(lowest(s).y).toBeLessThan(35);
    }
  });

  it('keeps every spot on it where it is while more of it runs off the drum', () => {
    const s = new Strand();
    const o = air(6);
    const end = vec3(0, 62, 4);
    const long = (): number => Math.hypot(end.y - 60, end.z) + 0.3;
    s.lay(one, end, long(), o);
    const [spot, way, was] = [new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < 60 * 9; i++) {
      end.z += 8 / 60;
      s.frame(1 / 60, one, end, long(), o);
      if (s.long < 10) continue;
      s.at(9, spot, way);
      // A handkerchief at nine metres.
      expect(spot.distanceTo(new Vector3(0, 60, 0))).toBeGreaterThan(8.4);
      expect(spot.distanceTo(new Vector3(0, 60, 0))).toBeLessThan(9.05);
      if (was.y > 0) expect(spot.distanceTo(was)).toBeLessThan(0.25);
      was.copy(spot);
    }
    expect(s.points.length).toBeLessThan(75);
    expect(s.points.at(-1)!.z).toBeCloseTo(end.z, 5);
  });

  it('lies over the edge of the bridge, and never in the stone', () => {
    // Wherever its points happen to be.
    for (const ends of [19.1, 19.6, 20.1, 20.6, 21.1]) {
      const deck = (_x: number, z: number, y: number): number => (z < ends && y > 58.5 ? 60 : 24);
      const s = new Strand();
      const o = air(0, deck);
      const [a, b] = [vec3(0, 61.5, 0), vec3(0, 62, 70)];
      s.lay(a, b, 82, o);
      play(s, 12, a, b, 82, o);
      let least = Infinity;
      for (let i = 0; i + 1 < s.points.length; i++)
        for (let k = 0; k <= 20; k++) {
          const p = new Vector3().lerpVectors(s.points[i]!, s.points[i + 1]!, k / 20);
          if (p.z < ends - 0.1) least = Math.min(least, p.y - 60);
        }
      expect(least).toBeGreaterThan(-0.12);
      // Behind the edge it goes down.
      expect(lowest(s).y).toBeLessThan(58);
    }
  });

  it('comes down when nobody holds it, and lies still', () => {
    const s = new Strand();
    const o = air(5);
    s.lay(one, other, 66.2, o);
    play(s, 20, undefined, undefined, 66.2, o);
    for (const p of s.points) {
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(0.1);
    }
    const was = copy(s);
    play(s, 1, undefined, undefined, 66.2, o);
    expect(moved(s, was)).toBeLessThan(0.03);
    expect(lengthOf(s)).toBeLessThan(68);
  });
});
