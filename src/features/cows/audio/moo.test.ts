import { describe, expect, it } from 'vitest';
import { filter, loudest, RATE, strength, type Samples } from '#audio/dsp.ts';
import { bell, chew, huff, moo, rattle, tear, tread } from './moo.ts';

const share = (x: Samples, kind: 'low' | 'high', hertz: number): number =>
  strength(filter(Float32Array.from(x), kind, hertz, 0.707, false)) / strength(x);
const part = (x: Samples, from: number, to: number): Samples =>
  x.slice(Math.round(from * RATE), Math.round(to * RATE));

describe('what cows sound like', () => {
  const plain = { seconds: 1.9, from: 98, top: 148, to: 112, open: 0.9, opens: 0.18, rough: 0.15, seed: 1 };
  const said = moo(plain);
  const hummed = moo({ ...plain, seconds: 0.9, top: 104, open: 0.08, opens: 0.3, seed: 2 });
  const called = moo({
    ...plain,
    seconds: 1.5,
    from: 150,
    top: 232,
    to: 168,
    open: 1,
    opens: 0.05,
    rough: 0.7,
  });

  it('begins with an M, opens up to an OO, and closes again', () => {
    const [m, oo, end] = [part(said, 0.05, 0.3), part(said, 0.8, 1.2), part(said, 1.65, 1.85)];
    expect(share(m, 'high', 700)).toBeLessThan(0.55 * share(oo, 'high', 700));
    expect(share(end, 'high', 700)).toBeLessThan(0.85 * share(oo, 'high', 700));
    expect(strength(part(said, 1.95, 2.05))).toBeLessThan(0.02);
  });

  it('is deep, and only a hum with her mouth shut', () => {
    expect(share(said, 'low', 900)).toBeGreaterThan(0.85);
    expect(share(hummed, 'high', 700)).toBeLessThan(0.5 * share(said, 'high', 700));
  });

  it('carries further when she calls', () => {
    expect(share(called, 'high', 700)).toBeGreaterThan(1.1 * share(said, 'high', 700));
  });

  it('has a bell that sings on, chains that do not, and a mouth full of grass', () => {
    const sings = (x: Samples): number => strength(part(x, 0.45, 0.5)) / strength(part(x, 0.02, 0.07));
    expect(sings(bell(4))).toBeGreaterThan(0.2);
    expect(sings(bell(4))).toBeLessThan(0.6);
    expect(share(rattle(5), 'high', 1500)).toBeGreaterThan(0.4);
    expect(share(tear(6), 'high', 800)).toBeGreaterThan(0.85);
    expect(share(tread(7), 'low', 250)).toBeGreaterThan(0.85);
    for (const x of [said, hummed, called, huff(1), tear(2), chew(3), bell(4), tread(5), rattle(6)])
      expect(loudest(x)).toBeLessThan(0.75);
  });
});
