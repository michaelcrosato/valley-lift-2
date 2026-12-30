/** What a hard landing does to the pad at the camp, and who puts it right. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Outfit } from '#features/outfit/api.ts';
import { findPerson } from '#features/people/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Matting, padOf, roomOver, struckAt } from './api.ts';
import { ALL, rise, SHEETS, TEARS, torn } from './sheets.ts';
import { cornersOf } from './view/laid.ts';
import { Plate } from './view/plate.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const begin = async (save?: SaveData): Promise<Simulation> => startSim(features, save ? { save } : {});
/** It has come down on its pad like that, whatever it really does there. */
const hit = (sim: Simulation, speed: number, drift = 0): void => {
  const { entity: craft } = playerCraft(sim.world)!;
  sim.world.emit('flight:touchdown', { craft, speed, drift, grade: 'hard', aloft: 60 });
  sim.advance(0.1);
};
const loose = (sim: Simulation): number => sim.world.state(Matting).loose.length;

describe('a landing', () => {
  it('leaves the pad alone if it is gentle, however often, and takes more of it the harder it is', () => {
    for (let speed = 0; speed < TEARS; speed += 0.1)
      for (let drift = 0; drift < 4; drift += 0.5) expect(torn(speed, drift)).toBe(0);
    let was = 0;
    for (let speed = TEARS; speed < 9; speed += 0.2) {
      expect(torn(speed, 0)).toBeGreaterThanOrEqual(Math.max(1, was));
      was = torn(speed, 0);
    }
    expect(torn(0.5, 6)).toBe(1);
  });

  it('tears up sheets near the helicopter, and never more than there are pegs for', async () => {
    const sim = await begin();
    for (let i = 0; i < 20; i++) hit(sim, 1.9, 2);
    expect(loose(sim)).toBe(0);
    hit(sim, 2.5);
    expect(loose(sim)).toBe(1);
    for (let i = 0; i < 6; i++) hit(sim, 6);
    const s = sim.world.state(Matting);
    expect(s.loose.length).toBe(ALL);
    expect(new Set(s.loose.map((l) => l.sheet)).size).toBe(ALL);
    for (const l of s.loose) {
      expect(l.high).toBeGreaterThan(0.1);
      expect(l.high).toBeLessThan(0.45);
      expect(Math.hypot(struckAt(l).x, struckAt(l).z)).toBeLessThan(9);
    }
  });
});

describe('sheets that have come loose', () => {
  it('are hammered down one after the other, for what the pegs cost', async () => {
    const sim = await begin();
    const before = sim.world.state(Outfit).money;
    const blows: number[] = [];
    let first = Infinity;
    sim.listen((e) => {
      if (e.type !== 'matting:blow') return;
      blows.push(e.data.high);
      first = Math.min(first, sim.world.time);
    });
    hit(sim, 3.2);
    expect(loose(sim)).toBe(2);
    const from = sim.world.time;
    while (loose(sim) > 0 && sim.world.time < from + 150) sim.advance(0.5);
    expect(loose(sim)).toBe(0);
    // She has to come out first, and she does not hurry.
    expect(first - from).toBeGreaterThan(2);
    expect(blows.length).toBeGreaterThan(6);
    expect(blows.length).toBeLessThan(40);
    expect(blows.filter((high) => high === 0)).toHaveLength(2);
    expect(sim.world.state(Outfit).money).toBe(before - 6);
    const p = findPerson(sim.world, 'dagny')!;
    sim.advance(1);
    expect(p.hammer).toBeNull();
    expect(p.busy).not.toBe('matting');
  });

  it('wait while an engine runs', async () => {
    const sim = await begin();
    hit(sim, 3.2);
    sim.send('flight:engine', { on: true });
    sim.advance(30);
    expect(loose(sim)).toBe(2);
    expect(sim.world.state(Matting).job).toBeNull();
  });

  it('are still loose in a saved game, and seen to there', async () => {
    const sim = await begin();
    hit(sim, 5);
    while (!sim.world.state(Matting).job) sim.advance(0.5);
    const again = await begin(JSON.parse(JSON.stringify(sim.save())) as SaveData);
    expect(again.world.state(Matting)).toEqual(sim.world.state(Matting));
    const from = again.world.time;
    while (loose(again) > 0 && again.world.time < from + 240) again.advance(0.5);
    expect(loose(again)).toBe(0);
  });

  it('lie flat under somebody who stands on them', async () => {
    const sim = await begin();
    hit(sim, 3);
    const l = sim.world.state(Matting).loose[0]!;
    const p = findPerson(sim.world, 'dagny')!;
    expect(roomOver(sim.world, l)).toBeGreaterThan(0.1);
    Object.assign(p, fromSite(padOf(sim.world), struckAt(l).x, struckAt(l).z));
    expect(roomOver(sim.world, l)).toBe(0);
  });
});

describe('the picture of a loose sheet', () => {
  it('starts flat where it is held and is as high as it says at the other end', () => {
    expect(rise(0)).toBe(0);
    expect(rise(0.3)).toBe(0);
    expect(rise(1)).toBe(1);
  });

  it('springs up, comes to rest, beats under a rotor and lies still under a skid', () => {
    const p = new Plate(0, 3);
    p.moves = 4;
    let most = 0;
    for (let i = 0; i < 240; i++) {
      p.frame(1 / 60, 0.3, Infinity, 0);
      most = Math.max(most, p.high);
      expect(p.high).toBeGreaterThanOrEqual(0);
    }
    expect(most).toBeGreaterThan(0.33);
    expect(most).toBeLessThan(0.6);
    expect(p.high).toBeCloseTo(0.3, 2);
    let [low, high] = [1, 0];
    for (let i = 0; i < 240; i++) {
      p.frame(1 / 60, 0.3, Infinity, 9);
      low = Math.min(low, p.high);
      high = Math.max(high, p.high);
    }
    expect(high - low).toBeGreaterThan(0.12);
    for (let i = 0; i < 60; i++) p.frame(1 / 60, 0.3, 0, 9);
    expect(p.high).toBe(0);
  });

  it('knows every sheet by its corners in the model of the camp', async () => {
    const file = readFileSync(join(import.meta.dirname, '../../../assets/built/places/larkspur.glb'));
    const long = file.readUInt32LE(12);
    const data = file.subarray(20 + long + 8);
    interface Packed {
      byteOffset: number;
      byteLength: number;
      byteStride: number;
      count: number;
      mode: string;
      filter?: string;
    }
    const model = JSON.parse(file.subarray(20, 20 + long).toString()) as {
      nodes: { name: string; mesh?: number }[];
      meshes: { primitives: { attributes: { POSITION: number } }[] }[];
      accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number }[];
      bufferViews: { extensions: Record<string, Packed> }[];
    };
    const node = model.nodes.find((n) => n.name === 'camp')!;
    const position = model.accessors[model.meshes[node.mesh!]!.primitives[0]!.attributes.POSITION]!;
    expect(position.componentType).toBe(5126);
    const [packed] = Object.values(model.bufferViews[position.bufferView]!.extensions) as [Packed];
    const { byteOffset, byteLength, byteStride, count, mode, filter } = packed;
    await MeshoptDecoder.ready;
    const out = new Uint8Array(count * byteStride);
    const from = new Uint8Array(data.subarray(byteOffset, byteOffset + byteLength));
    MeshoptDecoder.decodeGltfBuffer(out, count, byteStride, from, mode, filter);
    const numbers = new DataView(out.buffer);
    const get = (i: number, k: number): number =>
      numbers.getFloat32((position.byteOffset ?? 0) + i * byteStride + k * 4, true);
    const at = {
      count: position.count,
      getX: (i: number) => get(i, 0),
      getY: (i: number) => get(i, 1),
      getZ: (i: number) => get(i, 2),
    };
    for (const [i, sheet] of SHEETS.entries()) expect(cornersOf(sheet, at), `sheet ${i}`).toBeDefined();
  });
});
