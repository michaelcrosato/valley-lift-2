import { describe, expect, it } from 'vitest';
import { HULL } from '../hull.ts';
import { standsAt } from './bilge.ts';

describe('water in a boat', () => {
  it('stands a hand deep on her boards with two tons of it', () => {
    expect(standsAt(600, 0, 0) - HULL.deck).toBeGreaterThan(0.03);
    expect(standsAt(600, 0, 0) - HULL.deck).toBeLessThan(0.05);
    const deep = standsAt(2000, 0, 0) - HULL.deck;
    expect(deep).toBeGreaterThan(0.1);
    expect(deep).toBeLessThan(0.15);
  });

  it('runs to the low end and leaves the other one dry', () => {
    // Her stern lies five centimetres lower for each metre.
    const lean = 0.05;
    const middle = standsAt(150, 0, lean);
    expect(middle).toBeLessThan(HULL.deck);
    expect(middle + lean * HULL.flat).toBeGreaterThan(HULL.deck + 0.03);
    // Just as much to one side as to the other.
    expect(standsAt(150, 0.05, 0)).toBeCloseTo(standsAt(150, -0.05, 0), 3);
  });
});
