import { describe, expect, it } from 'vitest';
import { waterLevel } from '#world/river.ts';
import { BRIDGE, inBridge, PIECES } from './bridge.ts';

describe('Harrow Bridge', () => {
  it('has a gap in the middle that a helicopter fits through with room to spare', () => {
    // The Heron's rotor is 13.8 m across. Twice that is wide enough to be brave rather than mad.
    const wide = 14;
    const blocks = PIECES.filter((p) => Math.abs(p.z) - p.size[2] / 2 < wide);
    for (const p of blocks) expect(p.y + p.size[1] / 2).toBeLessThan(BRIDGE.deck - 24);
  });

  it('stands across the river', () => {
    const { x, z } = inBridge(0, 0);
    expect(waterLevel(x, z, 0)).toBeDefined();
    expect(waterLevel(x, z, 0)!).toBeLessThan(BRIDGE.deck - 30);
  });
});
