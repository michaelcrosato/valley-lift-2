import { describe, expect, it } from 'vitest';
import { dye } from './dye.ts';

const [PAINT, CLOTH, HAIR] = [0, 12, 20];
const of = (...corners: readonly (readonly [r: number, g: number, b: number])[]): Uint8Array =>
  Uint8Array.from(corners.flatMap((c) => [...c, 255]));
const on =
  (...surfaces: readonly number[]) =>
  (corner: number): number =>
    surfaces[corner]! / 255;
const corner = (all: Uint8Array, i: number): number[] => Array.from(all.slice(i * 4, i * 4 + 4));

describe('dyeing', () => {
  it('turns every shade of a colour into the same shade of another', () => {
    const cloth = of([200, 160, 120], [100, 80, 60], [240, 192, 144]);
    const out = dye(cloth, on(CLOTH, CLOTH, CLOTH), { '#c8a078': '#405090' });
    expect(corner(out, 0)).toEqual([0x40, 0x50, 0x90, 255]);
    expect(corner(out, 1)).toEqual([0x20, 0x28, 0x48, 255]);
    expect(corner(out, 2)[2]).toBeCloseTo(0x90 * 1.2, -1);
    // What it was dyed from is still there for the next one.
    expect(corner(cloth, 0)).toEqual([200, 160, 120, 255]);
  });

  it('leaves alone what is not cloth, and colours that nobody asked about', () => {
    const all = of([200, 160, 120], [200, 160, 120], [60, 120, 200], [10, 8, 6]);
    const out = dye(all, on(HAIR, PAINT, CLOTH, CLOTH), { '#c8a078': '#405090' });
    // The last one is nearly black: a seam, or the inside of a pocket.
    expect(Array.from(out)).toEqual(Array.from(all));
  });

  it('takes the nearest of two colours, and stops at white', () => {
    const out = dye(of([190, 150, 110], [255, 250, 120]), on(CLOTH, CLOTH), {
      '#c8a078': '#ff0000',
      '#c89678': '#00ff00',
      '#80803c': '#f0f0f0',
    });
    expect(corner(out, 0)[0]).toBeGreaterThan(200);
    expect(corner(out, 0)[1]).toBe(0);
    expect(Math.max(...corner(out, 1))).toBe(255);
  });
});
