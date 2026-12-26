import { defineState, type World } from '#kernel/index.ts';

/** The place the outfit works from. */
export const HOME = 'larkspur';

export interface Entry {
  readonly time: number;
  /** Message id saying what for, with its values. */
  readonly what: string;
  readonly params: Readonly<Record<string, string | number>>;
  readonly amount: number;
}

export interface OutfitData {
  money: number;
  ledger: Entry[];
  /** Price of a kilogram of fuel. */
  fuelPrice: number;
  /** Kilograms bought since the last time it was written in the ledger. */
  fuelling: number;
}
export const Outfit = defineState<OutfitData>('outfit', () => ({
  money: 340,
  ledger: [],
  fuelPrice: 0.45,
  fuelling: 0,
}));

/** Money in or out, with a reason. */
export const book = (world: World, amount: number, what: string, params: Entry['params'] = {}): void => {
  const o = world.state(Outfit);
  const whole = Math.round(amount);
  if (whole === 0) return;
  o.money += whole;
  o.ledger.push({ time: world.time, what, params, amount: whole });
  world.emit('outfit:money', { amount: whole, now: o.money, what });
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    'outfit:money': { amount: number; now: number; what: string };
    'outfit:fuelling': { on: boolean };
  }
}
