/** A helicopter by itself over a bare plain, for flying by hand from a test. */
import { defineSim, headingToQuat, set3, vec3, type Simulation } from '#kernel/index.ts';
import type { Terrain } from '#world/terrain.ts';
import {
  carry,
  Craft,
  newCraft,
  parkedHeight,
  Pilot,
  type Assist,
  type CraftData,
} from '#features/flight/api.ts';
import flight from '#features/flight/sim.ts';
import { Ground } from '#features/ground/api.ts';
import { HERON } from '#features/heron/numbers.ts';
import heron from '#features/heron/sim.ts';
import { Body, makeBody, Physics, type BodyData } from '#features/physics/api.ts';
import physics from '#features/physics/sim.ts';
import { Weather } from '#features/weather/api.ts';
import { startSim } from './headless.ts';

export type Stick = Partial<CraftData['stick']>;

export interface LabOptions {
  /** Metres under the skids. 0 is parked with the engine off, anything else is hovering. */
  readonly height?: number;
  readonly fuel?: number;
  /** Kilograms in the cabin. */
  readonly load?: number;
  readonly assist?: Assist;
  /** m/s of steady wind out of the west. */
  readonly wind?: number;
  /** Degrees the plain rises toward the east. */
  readonly slope?: number;
}

export interface Lab {
  readonly sim: Simulation;
  readonly craft: CraftData;
  readonly body: BodyData;
  /** Everything that happened, oldest first. */
  readonly events: { readonly type: string; readonly data: Record<string, unknown> }[];
  /** Holds the controls like this for so many seconds. `watch` is called ten times a second. */
  fly(seconds: number, stick?: Stick, watch?: () => void): void;
}

/** About as high as the camp. */
const PLAIN = 60;

/** Takes the place of the valley's own ground, by having its id: no hills, no trees, no river. */
const plain = (slope: number): ReturnType<typeof defineSim> =>
  defineSim({
    id: 'ground',
    requires: ['physics'],
    setup(world) {
      const rise = Math.tan((slope * Math.PI) / 180);
      const height = (x: number): number => PLAIN + x * rise;
      world.provide(Ground, {
        terrain: undefined as unknown as Terrain,
        height,
        normal: (out) => set3(out, -Math.sin(Math.atan(rise)), Math.cos(Math.atan(rise)), 0),
        water: () => undefined,
        top: height,
        kind: () => 'grass',
        trees: () => [],
      });
      const solid = world.use(Physics);
      const half = Math.atan(rise) / 2;
      solid.addSolid('ground', [
        solid.rapier.ColliderDesc.cuboid(9000, 5, 9000)
          .setRotation({ x: 0, y: 0, z: Math.sin(half), w: Math.cos(half) })
          .setTranslation(5 * Math.sin(half * 2), PLAIN - 5 * Math.cos(half * 2), 0),
      ]);
    },
  });

/** Weather that never changes. */
const still = defineSim({ id: 'weather', requires: ['ground'], states: [Weather] });

export const startLab = async (o: LabOptions = {}): Promise<Lab> => {
  const { height = 0, fuel = 400, load = 0 } = o;
  const place = defineSim({
    id: 'lab',
    requires: ['heron', 'weather'],
    start(world) {
      const e = world.spawn();
      const p = vec3(0, PLAIN + parkedHeight(HERON) + height, 0);
      const { shape, emptyMass: mass } = HERON;
      world.add(e, Body, makeBody({ shape, mass, inertia: { ...HERON.inertia }, p, q: headingToQuat(0) }));
      const c = world.add(e, Craft, newCraft('heron', HERON, fuel));
      carry(c, 'lab', load);
      if (height > 0) {
        c.engine = 'running';
        c.rotor.speed = HERON.rotor.speed;
        c.rotor.inflow = 9;
        c.lever.collective = 0.13;
        c.read.landed = false;
        c.read.airborneFor = 10;
      }
      Object.assign(world.state(Pilot), { craft: e, assist: o.assist ?? 'full' });
      const air = { wind: o.wind ?? 0, toward: Math.PI / 2 };
      Object.assign(world.state(Weather), { ...air, high: air, rough: 0 });
    },
  });
  const sim = await startSim([physics, plain(o.slope ?? 0), still, flight, heron, place]);
  const e = sim.world.state(Pilot).craft!;
  const events: Lab['events'] = [];
  sim.listen((ev) => events.push({ type: ev.type, data: ev.data }));
  const lab: Lab = {
    sim,
    craft: sim.world.need(e, Craft),
    body: sim.world.need(e, Body),
    events,
    fly(seconds, stick = {}, watch) {
      sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0, ...stick });
      for (let i = Math.round(seconds * 10); i > 0; i--) {
        sim.advance(0.1);
        watch?.();
      }
    },
  };
  // Let it find its balance in the air before anyone measures anything.
  if (height > 0) lab.fly(4);
  return lab;
};
