import { describe, expect, it } from 'vitest';
import { body, BONES } from './body.ts';
import { bend, clothe, newBones, poseOf, Posture } from './pose.ts';
import type { Holds } from '../api.ts';

const dog = body();
const n = dog.share.length;
const still = { speed: 0, way: 0, yaw: 0, up: 0, wags: 0, pants: 0, barks: 0 };
/** Where all its points are, after so many seconds of this. */
const held = (m: Partial<typeof still> & { holds: Holds }, seconds = 1.5): Float32Array => {
  const posture = new Posture();
  let pose = poseOf('stands');
  for (let i = 0; i < seconds * 60; i++) pose = posture.next({ ...still, ...m }, 1 / 60);
  const bones = newBones();
  bend(pose, bones);
  const out = new Float32Array(n * 3);
  clothe(dog, bones, dog.position, out);
  return out;
};
const ys = (p: Float32Array): number[] => Array.from({ length: n }, (_, i) => p[i * 3 + 1]!);

describe('the shape of a dog', () => {
  it('has no holes, and every point hangs on bones that there are', () => {
    expect([dog.position.length, dog.normal.length, dog.look.length]).toEqual([n * 3, n * 3, n * 3]);
    expect(Math.max(...dog.index)).toBe(n - 1);
    expect(Math.max(...dog.bones)).toBe(BONES - 1);
    const edges = new Map<string, number>();
    for (let i = 0; i < dog.index.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const [a, b] = [dog.index[i + k]!, dog.index[i + ((k + 1) % 3)]!];
        const key = a < b ? `${a} ${b}` : `${b} ${a}`;
        edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1));
      }
    expect([...edges.values()].every((v) => v === 0)).toBe(true);
  });

  it('is where it was built as long as it stands', () => {
    const bones = newBones();
    bend(poseOf('stands'), bones);
    const out = new Float32Array(n * 3);
    clothe(dog, bones, dog.position, out);
    // All but the tail, which it carries a little higher than it was built.
    for (let i = 0; i < n; i++)
      if (dog.position[i * 3 + 2]! < 0.33)
        for (let k = 0; k < 3; k++)
          expect(Math.abs(out[i * 3 + k]! - dog.position[i * 3 + k]!)).toBeLessThan(0.02);
  });
});

describe('how a dog holds itself', () => {
  const top = Math.max(...ys(held({ holds: 'stands' })));

  it.each(['stands', 'sits', 'lies', 'dozes', 'curls', 'sniffs', 'barks', 'shakes', 'scratches'] as const)(
    'neither floats nor sinks in when it %s',
    (holds) => {
      const low = Math.min(...ys(held({ holds })));
      expect(low).toBeGreaterThan(-0.06);
      expect(low).toBeLessThan(0.03);
    },
  );

  it('is lower the more it rests, and lowest asleep', () => {
    const high = (holds: Holds): number => Math.max(...ys(held({ holds })));
    expect(high('sits')).toBeGreaterThan(0.62);
    expect(high('lies')).toBeLessThan(0.68 * top);
    expect(high('curls')).toBeLessThan(high('lies'));
  });

  it('puts its feet on the ground at any speed, and never under it', () => {
    for (const speed of [0.6, 1.1, 2.4, 6.4])
      for (let way = 0; way < 1; way += 0.1) {
        const low = Math.min(...ys(held({ holds: 'stands', speed, way }, 0.5)));
        expect(low).toBeGreaterThan(-0.05);
        // Running, all four of them are in the air now and then.
        expect(low).toBeLessThan(speed > 4 ? 0.16 : 0.05);
      }
  });
});
