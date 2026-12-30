/** What the pilot draws of the valley, and what they still know of it in fog. */
import { beforeAll, describe, expect, it } from 'vitest';
import { hoverAt } from '#app/debug/hover.ts';
import { samplePath } from '#world/path.ts';
import { ROAD } from '#world/layout.ts';
import { RIVER_LINE } from '#world/river.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import type { GameEvents, SaveData, SimFeature, Simulation } from '#kernel/index.ts';
import { allFeatures, diskAsset, startSim } from '../../../tests/support/headless.ts';
import { loadTerrain } from '#world/terrain.ts';
import {
  Chart,
  draw,
  isDrawn,
  lost,
  middleOf,
  reachable,
  shareOf,
  SQUARES,
  squareAt,
  type ChartData,
} from './api.ts';
import { free, reachFrom } from './look.ts';
import { at, drawPiece, PIECES, SHEET, wayOf, type Land, type Pencil } from './ui/ink.ts';
import { within } from './ui/marks.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const chartOf = (sim: Simulation): ChartData => sim.world.state(Chart);
const knows = (sim: Simulation, x: number, z: number): boolean =>
  isDrawn(chartOf(sim), squareAt(x), squareAt(z));
/** Flies straight from one spot to another, whatever the helicopter thinks of it. */
const fly = (
  sim: Simulation,
  [x0, z0]: readonly [number, number],
  [x1, z1]: readonly [number, number],
  height: number,
  speed: number,
): void => {
  const long = Math.hypot(x1 - x0, z1 - z0);
  const heading = Math.atan2(x1 - x0, -(z1 - z0));
  for (let s = 0; s < long; s += speed * 0.25) {
    hoverAt(sim, x0 + ((x1 - x0) * s) / long, z0 + ((z1 - z0) * s) / long, height, heading, speed);
    sim.advance(0.25);
  }
};

describe('the map', () => {
  it('begins with what one sees from the camp, and nothing of the town', async () => {
    const sim = await startSim(features);
    sim.advance(3);
    expect(knows(sim, -880, 1080)).toBe(true);
    expect(knows(sim, 1120, -930)).toBe(false);
    expect(shareOf(chartOf(sim))).toBeLessThan(0.03);
  });

  it('grows with every flight, forgets nothing, and is still there after a break', async () => {
    const sim = await startSim(features);
    sim.advance(1);
    const before = shareOf(chartOf(sim));
    fly(sim, [-880, 1080], [100, 900], 120, 50);
    const { seen, count } = chartOf(sim);
    expect(shareOf(chartOf(sim))).toBeGreaterThan(before + 0.04);
    expect(knows(sim, 0, 900)).toBe(true);
    expect(knows(sim, -880, 1080)).toBe(true);
    const bits = seen.reduce((n, b) => n + b.toString(2).replaceAll('0', '').length, 0);
    expect(bits).toBeGreaterThanOrEqual(count);
    const again = await startSim(features, {
      save: JSON.parse(JSON.stringify(sim.save())) as SaveData,
    });
    expect(chartOf(again).seen).toEqual(seen);
  });

  it('has nothing on it that a hill was in the way of', async () => {
    const sim = await startSim(features);
    const { terrain } = sim.world.use(Ground);
    const eye = { x: -880, y: terrain.height(-880, 1080) + 60, z: 1080 };
    let [open, hidden] = [0, 0];
    for (let i = 0; i < SQUARES; i++)
      for (let j = 0; j < SQUARES; j++) {
        const [x, z] = [middleOf(i), middleOf(j)];
        if (Math.hypot(x - eye.x, z - eye.z) > reachFrom(60)) continue;
        if (free(terrain.height, eye, x, z)) open++;
        else hidden++;
      }
    expect(open).toBeGreaterThan(50);
    expect(hidden).toBeGreaterThan(20);
    // Whoever is higher sees more.
    eye.y += 500;
    let above = 0;
    for (let i = 0; i < SQUARES; i++)
      for (let j = 0; j < SQUARES; j++) {
        const [x, z] = [middleOf(i), middleOf(j)];
        if (Math.hypot(x - eye.x, z - eye.z) <= reachFrom(60) && free(terrain.height, eye, x, z)) above++;
      }
    expect(above).toBeGreaterThan(open);
  });

  it('can be finished', async () => {
    const { height } = await loadTerrain(diskAsset);
    const c = { seen: Array.from({ length: (SQUARES * SQUARES) / 32 }, () => 0), count: 0 } as ChartData;
    const up = 90;
    for (let x = -3300; x <= 3300; x += 440)
      for (let z = -3300; z <= 3300; z += 440) {
        const eye = { x, y: height(x, z) + up, z };
        for (let i = squareAt(x - reachFrom(up)); i <= squareAt(x + reachFrom(up)); i++)
          for (let j = squareAt(z - reachFrom(up)); j <= squareAt(z + reachFrom(up)); j++) {
            const [mx, mz] = [middleOf(i), middleOf(j)];
            if (isDrawn(c, i, j) || Math.hypot(mx - x, mz - z) > reachFrom(up)) continue;
            if (free(height, eye, mx, mz) && draw(c, i, j) && reachable(i, j)) c.count++;
          }
      }
    expect(shareOf(c)).toBeGreaterThan(0.98);
  });
});

describe('fog', () => {
  it('takes your place on the map away, and leaves you a compass and a watch', async () => {
    const sim = await startSim(features);
    const { world } = sim;
    sim.send('fog:hold', { deep: 60 });
    sim.advance(1);
    const found: GameEvents['chart:found'][] = [];
    sim.listen((e) => {
      if (e.type === 'chart:found') found.push(e.data);
    });
    // Over it one sees where one is, and in it one does not.
    fly(sim, [-400, 400], [-482, 434], 160, 20);
    expect(lost(world)).toBe(false);
    expect(chartOf(sim).sure).not.toBeNull();
    fly(sim, [-482, 434], [-780, 525], 14, 12);
    expect(lost(world)).toBe(true);
    const { sure, reckoned } = chartOf(sim);
    // It is reckoned from where you were sure, about as far as you have flown.
    const gone = Math.hypot(reckoned!.x - sure!.x, reckoned!.z - sure!.z);
    expect(gone).toBeGreaterThan(170);
    expect(gone).toBeLessThan(480);
    expect(found).toEqual([]);
    fly(sim, [-780, 525], [-860, 560], 200, 20);
    expect(lost(world)).toBe(false);
    expect(found).toHaveLength(1);
    expect(found[0]!.after).toBeGreaterThan(15);
    expect(chartOf(sim).notes.map((n) => n.what)).toEqual(['fog']);
  });
});

describe('notes', () => {
  it('stand where something happened, once for each spot, and never cover the paper', async () => {
    const sim = await startSim(features);
    sim.advance(0.5);
    const { entity: craft } = playerCraft(sim.world)!;
    const wire = (x: number): void => {
      sim.world.emit('telegraph:caught', { craft, x, y: 80, z: 0 } as GameEvents['telegraph:caught']);
      sim.advance(0.05);
    };
    wire(0);
    wire(100);
    expect(chartOf(sim).notes).toHaveLength(1);
    for (let k = 1; k < 30; k++) wire(k * 600 - 8000);
    expect(chartOf(sim).notes.length).toBeLessThanOrEqual(12);
  });
});

describe('the drawing', () => {
  it('is the same every time, stays near its own piece, and has the river and the road in it', async () => {
    const terrain = await loadTerrain(diskAsset);
    const land: Land = {
      terrain,
      ways: [wayOf(ROAD)],
      farm: { things: new Float32Array(0), starts: new Uint32Array(100_000) } as unknown as Land['farm'],
      buildings: [],
      poles: [],
    };
    const strokes = (i: number, j: number): { log: string[]; far: number } => {
      const log: string[] = [];
      let far = 0;
      const see = (x: number, y: number): void => {
        const [cx, cy] = [((i + 0.5) * SHEET) / PIECES, ((j + 0.5) * SHEET) / PIECES];
        far = Math.max(far, Math.abs(x - cx), Math.abs(y - cy));
      };
      const g: Pencil = {
        strokeStyle: '',
        fillStyle: '',
        lineWidth: 1,
        beginPath: () => undefined,
        closePath: () => undefined,
        moveTo: see,
        lineTo: see,
        fillRect: see,
        fill: () => undefined,
        stroke() {
          const ink = typeof g.strokeStyle === 'string' ? g.strokeStyle : '';
          log.push(`${ink} ${g.lineWidth.toFixed(2)}`);
        },
      };
      drawPiece(g, land, i, j);
      return { log, far };
    };
    const pieceOf = (v: number): number => Math.floor((at(v) / SHEET) * PIECES);
    const water = RIVER_LINE[Math.floor(RIVER_LINE.length / 2)]!;
    const wet = strokes(pieceOf(water.x), pieceOf(water.z));
    expect(wet.log.some((s) => s.startsWith('rgb(160 180 184)'))).toBe(true);
    expect(wet.log).toEqual(strokes(pieceOf(water.x), pieceOf(water.z)).log);
    expect(wet.far).toBeLessThan((SHEET / PIECES) * 1.2);
    const road = samplePath(
      ROAD.points.map(([x = 0, z = 0]) => ({ x, z })),
      40,
    )[60]!;
    expect(strokes(pieceOf(road.x), pieceOf(road.z)).log.some((s) => s.startsWith('rgb(236 222 190'))).toBe(
      true,
    );
  });

  it('keeps the paper full at the edge of the valley', () => {
    expect(within({ x: 4000, z: -4000, across: 3400 })).toEqual({ x: 2396, z: -2396, across: 3400 });
    expect(within({ x: 500, z: -20, across: 3400 })).toEqual({ x: 500, z: -20, across: 3400 });
  });
});
