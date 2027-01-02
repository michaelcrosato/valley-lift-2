import { describe, expect, it } from 'vitest';
import { free, latest, numberOf, SLOTS, type Kept, type Slot } from './games.ts';

const kept = (slot: Slot, when: number): Kept => ({ slot, when, build: '', data: {} as Kept['data'] });

describe('three saved games', () => {
  it('keep the one there was before as the first', () => {
    // This name is in the browsers of everybody who has played.
    expect(SLOTS[0]).toBe('auto');
    expect(numberOf('auto')).toBe(1);
    expect(new Set(SLOTS).size).toBe(3);
  });

  it('go on with the one played last', () => {
    expect(latest([])).toBeUndefined();
    expect(latest([kept('auto', 5), kept('second', 9), kept('third', 7)])?.slot).toBe('second');
  });

  it('put a new one where nobody loses theirs, and nowhere when all are taken', () => {
    expect(free([])).toBe('auto');
    expect(free([kept('auto', 1), kept('third', 2)])).toBe('second');
    expect(free(SLOTS.map((s) => kept(s, 1)))).toBeUndefined();
  });
});
