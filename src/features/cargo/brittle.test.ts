import { describe, expect, it } from 'vitest';
import { hoverAt } from '#app/debug/hover.ts';
import { playerCraft } from '#features/flight/api.ts';
import { clamp, defineSim } from '#kernel/index.ts';
import { allFeatures, only, startSim } from '../../../tests/support/headless.ts';
import { startLab } from '../../../tests/support/lab.ts';
import { BRITTLE, Hold, leftIn, weighHold, type Crate } from './api.ts';
import { BEARS, broken, knocks, remains, trembles, wears } from './brittle.ts';

/** Which share of all panes is broken once they have been through so much. */
const lost = (worn: number, crates = 200): number => {
  let n = 0;
  for (let id = 1; id <= crates; id++) n += broken({ id, worn }, 6).filter(Boolean).length;
  return n / (crates * 6);
};

/** How far to push, by how fast it is: straight through to where it is smooth, or never faster than a bicycle. */
const quick = (speed: number): number => (speed < 30 ? 1 : 0.4);
const slow = (speed: number): number => clamp((14 - speed) * 0.15, -0.3, 0.4);

describe('panes of glass in a crate', () => {
  it('stand a floor that only hums, and a soft landing', () => {
    const hums = trembles({ shake: 0.06, bump: 0.3, sway: 0.2 });
    expect(hums).toBeLessThan(BEARS);
    expect(wears(hums)).toBe(0);
    expect(lost(4)).toBe(0);
    expect(lost(knocks(0.7))).toBe(0);
  });

  it('break one after the other, and a few of them outlast nearly everything', () => {
    const shares = [5, 9, 16, 30, 60].map((worn) => lost(worn));
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(lost(8.5)).toBeGreaterThan(0.1);
    expect(lost(8.5)).toBeLessThan(0.35);
    expect(lost(60)).toBeLessThan(0.95);
    // One that is broken stays broken.
    const early = broken({ id: 7, worn: 12 }, 6);
    const late = broken({ id: 7, worn: 30 }, 6);
    expect(early.every((gone, n) => !gone || late[n])).toBe(true);
  });

  it('are taken out one by one, and what is broken stays in the crate', () => {
    const crate = { id: 7, worn: 12 };
    const lies = broken(crate, 6);
    const good = lies.filter((gone) => !gone).length;
    expect(good).toBeGreaterThan(1);
    expect(good).toBeLessThan(6);
    for (let left = good; left >= 0; left--) {
      const now = remains({ ...crate, condition: left / 6 }, 6);
      expect(now.map((n) => n === 'broken')).toEqual(lies);
      expect(now.filter((n) => n === 'whole')).toHaveLength(left);
    }
  });

  it('do not mind being flown, if one gets through the shudder quickly', async () => {
    const lab = await startLab({ height: 60, load: 180 });
    const fly = (pitch: (speed: number) => number, seconds: number): number => {
      let worn = 0;
      for (let t = 0; t < seconds; t += 0.1) {
        lab.fly(0.1, { pitch: pitch(lab.craft.read.speed) });
        worn += wears(trembles(lab.craft.read)) * 0.1;
      }
      return worn;
    };
    expect(lost(fly(quick, 45))).toBe(0);
  });

  it('do not like it slow, and each that goes is told once', async () => {
    const china = defineSim({
      id: 'china',
      requires: ['cargo'],
      content: [BRITTLE.entry('china', { holds: 6, of: 'cargo.spoons' })],
    });
    const sim = await startSim([...only(await allFeatures(), 'player'), china]);
    sim.advance(0.1);
    hoverAt(sim, -1900, 1900, 60, 0.9, 0);
    const { entity, craft } = playerCraft(sim.world)!;
    const crates = [0, 1, 2, 3].map((slot): Crate => ({
      ...{ id: 900 + slot, kind: 'china', mass: 45, fragile: 0, condition: 1, to: 'larkspur', ready: true },
      at: { slot },
    }));
    sim.world.need(entity, Hold).crates.push(...crates);
    weighHold(sim.world, entity);
    const told: number[] = [];
    sim.listen((e) => {
      if (e.type === 'cargo:broken') told.push(e.data.left);
    });
    for (let t = 0; t < 70; t += 0.1) {
      sim.send('flight:stick', { pitch: slow(craft.read.speed), roll: 0, yaw: 0, climb: 0 });
      sim.advance(0.1);
    }
    const left = crates.reduce((n, c) => n + leftIn(sim.world, c), 0);
    expect(craft.wrecked).toBe(false);
    expect(left).toBeLessThan(18);
    expect(told.length).toBe(24 - left);
  });
});
