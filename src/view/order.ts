/**
 * What is drawn after what. Solid things go from near to far, because whatever is hidden behind them then costs nothing.
 * What lets light through is drawn when all of those are there, and it goes from far to near: the later one lies on top.
 * The river is the first of them, since nobody ever sees anything through it that is not on its bed.
 */
export const ORDER = {
  grass: 40,
  trees: 60,
  woods: 70,
  ground: 100,
  sky: 900,

  water: 1,
  // In a boat, which lies on it.
  bilge: 2,
  wires: 4,
  panes: 5,
  tailRotor: 6,
  rotor: 7,
  lights: 9,
  leaves: 11,
  puffs: 12,
  rain: 13,
} as const;
