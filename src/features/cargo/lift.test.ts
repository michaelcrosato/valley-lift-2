import { describe, expect, it } from 'vitest';
import type { Stop } from './cart.ts';
import { across, byDoor, byPile, lifted, round, sideOf, slid, stands } from './lift.ts';

const cart: Stop = { x: 40, z: -12, heading: 0.7 };
const s = Math.sin(cart.heading);
const c = Math.cos(cart.heading);
/** Metres right of the cart and behind its middle. */
const local = (p: { x: number; z: number }): { right: number; back: number } => ({
  right: (p.x - cart.x) * c + (p.z - cart.z) * s,
  back: (p.z - cart.z) * c - (p.x - cart.x) * s,
});
const spot = (right: number, back: number): { x: number; z: number } => ({
  x: cart.x + right * c - back * s,
  z: cart.z + right * s + back * c,
});
const steps = Array.from({ length: 101 }, (_, i) => i / 100);
/** The same way round or half a turn from it: a crate looks the same. */
const square = (a: number, b: number): number => Math.abs(Math.sin(a - b));

describe('a crate between the ground and the cart', () => {
  it.each([0, -1.05, 1.05])('goes from where it stands to the middle of the deck, %f behind', (back) => {
    const from = spot(1.42, back);
    const [first, last] = [byPile(cart, from, 0)!, byPile(cart, from, 1)!];
    expect(Math.hypot(first.crate.x - from.x, first.crate.z - from.z)).toBeLessThan(1e-9);
    expect(square(first.crate.heading, cart.heading)).toBeLessThan(1e-9);
    expect(Math.hypot(last.crate.x - cart.x, last.crate.z - cart.z)).toBeLessThan(1e-9);
    expect(square(last.crate.heading, cart.heading)).toBeLessThan(1e-9);
  });

  it.each([0, -1.05, 1.05])(
    'stays in the arms of somebody who never stands in the cart, %f behind',
    (back) => {
      const from = spot(1.42, back);
      let was = byPile(cart, from, 0)!;
      for (const on of steps) {
        const now = byPile(cart, from, on)!;
        const far = Math.hypot(now.crate.x - now.hands.x, now.crate.z - now.hands.z);
        expect(far).toBeCloseTo(0.8, 6);
        // Before them, not beside them.
        const ahead =
          (now.crate.x - now.hands.x) * Math.sin(now.hands.heading) -
          (now.crate.z - now.hands.z) * Math.cos(now.hands.heading);
        expect(ahead).toBeCloseTo(far, 6);
        expect(local(now.hands).right).toBeGreaterThan(0.6);
        expect(Math.hypot(now.crate.x - was.crate.x, now.crate.z - was.crate.z)).toBeLessThan(0.08);
        was = now;
      }
    },
  );

  it('is above the deck before it comes over it', () => {
    for (const back of [0, -1.05, 1.05])
      for (const on of steps) {
        const { crate } = byPile(cart, spot(1.42, back), on)!;
        const over = Math.abs(local(crate).right) < 0.95 && Math.abs(local(crate).back) < 1.05;
        if (over) expect(lifted(0.05, 0.8, on), `${back} ${on}`).toBeGreaterThanOrEqual(0.8);
      }
  });

  it('is out of reach in the second row', () => {
    expect(byPile(cart, spot(2.54, 0), 0)).toBeUndefined();
  });
});

describe('whoever moves it', () => {
  it('is there before it moves, and leaves when it lies still', () => {
    for (const t of steps) {
      if (across(t) > 0 && across(t) < 1) expect(stands(t)).toBeGreaterThan(0.99);
      if (stands(t) < 0.99) expect(across(t) % 1).toBe(0);
    }
    expect(stands(0)).toBe(0);
    expect(stands(1)).toBe(0);
  });

  it('stands on the far side of the cart from the helicopter and faces it', () => {
    for (const side of [-1, 1] as const) {
      const craft = spot(side * 2, 0.4);
      expect(sideOf(cart, craft)).toBe(side);
      const at = byDoor(cart, craft, 1);
      expect(local(at).right * side).toBeLessThan(-0.6);
      const to = { x: at.x + Math.sin(at.heading), z: at.z - Math.cos(at.heading) };
      expect(Math.hypot(to.x - cart.x, to.z - cart.z)).toBeLessThan(0.4);
    }
  });

  it('walks round the wheels', () => {
    const bar = { ...spot(0.29, 1.13), heading: cart.heading };
    for (const to of [byDoor(cart, spot(-2, 0), 1), byPile(cart, spot(1.42, 0), 0)!.hands])
      for (const part of steps) {
        const at = local(round(cart, bar, to, part));
        const clear = at.back > 0.75 || at.right > 0.55;
        expect(clear, `${at.right} ${at.back}`).toBe(true);
      }
  });

  it('gives a crate a shove, and it comes to rest by itself', () => {
    const early = slid(1) - slid(0.8);
    const late = slid(0.2) - slid(0);
    expect(early).toBeGreaterThan(5 * late);
  });
});
