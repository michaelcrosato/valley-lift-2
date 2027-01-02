/** A helicopter by itself over a bare plain, for flying by hand from a test. */
import {
  defineSim,
  headingToQuat,
  set3,
  vec3,
  type Entity,
  type SaveData,
  type Simulation,
} from '#kernel/index.ts';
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
import { addLoad, hookOn, LOADS, Slung, type Load, type SlungData } from '#features/hook/api.ts';
import hook from '#features/hook/sim.ts';
import { Body, makeBody, Physics, SHAPES, type BodyData } from '#features/physics/api.ts';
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
  /** Kilograms on a line: in the air it hangs there, and on the ground it stands ahead and is hooked on. */
  readonly slung?: number;
  /** What else that is than a box, 1.2 m wide. */
  readonly like?: Partial<Load>;
  /** Goes on from here instead. */
  readonly save?: SaveData;
}

export interface Lab {
  readonly sim: Simulation;
  readonly craft: CraftData;
  readonly body: BodyData;
  /** What hangs under it, or stands ahead of it. */
  readonly load?: { readonly entity: Entity; readonly slung: SlungData; readonly body: BodyData };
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
        floor: () => undefined,
        height,
        normal: (out) => set3(out, -Math.sin(Math.atan(rise)), Math.cos(Math.atan(rise)), 0),
        water: () => undefined,
        top: height,
        kind: () => 'grass',
        tread: () => 'grass',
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

/** Metres of line in the lab. */
export const LINE = 10;

export const startLab = async (o: LabOptions = {}): Promise<Lab> => {
  const { height = 0, fuel = 400, load = 0, slung, save } = o;
  const box = { half: 0.6, line: LINE };
  const place = defineSim({
    id: 'lab',
    requires: ['heron', 'weather', 'hook'],
    content: [
      SHAPES.entry('lab-box', ({ ColliderDesc }) => [
        ColliderDesc.cuboid(box.half, box.half, box.half).setFriction(0.8),
      ]),
      LOADS.entry('lab-box', {
        mass: slung ?? 300,
        inertia: vec3(0.25 * (slung ?? 300), 0.25 * (slung ?? 300), 0.25 * (slung ?? 300)),
        shape: 'lab-box',
        feet: [-1, 1].flatMap((x) => [-1, 1].map((z) => vec3(x * box.half, -box.half, z * box.half))),
        eye: vec3(0, 1.2, 0),
        line: box.line,
        drag: 1.4,
        ...o.like,
      }),
    ],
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
      if (slung !== undefined) {
        const { y } = world.need(e, Body).p;
        const at =
          height > 0
            ? vec3(0, y + HERON.hook!.y - (o.like?.line ?? LINE) - (o.like?.eye?.y ?? 1.2), HERON.hook!.z)
            : vec3(0, PLAIN + box.half, -8);
        if (!hookOn(world, e, addLoad(world, 'lab-box', at)))
          throw new Error('The line of the lab does not reach its hook.');
      }
      const air = { wind: o.wind ?? 0, toward: Math.PI / 2 };
      Object.assign(world.state(Weather), { ...air, high: air, rough: 0 });
    },
  });
  const sim = await startSim(
    [physics, plain(o.slope ?? 0), still, flight, heron, hook, place],
    save && { save },
  );
  const e = sim.world.state(Pilot).craft!;
  const [hung] = sim.world.query(Slung, Body);
  const events: Lab['events'] = [];
  sim.listen((ev) => events.push({ type: ev.type, data: ev.data }));
  const lab: Lab = {
    sim,
    craft: sim.world.need(e, Craft),
    body: sim.world.need(e, Body),
    ...(hung && { load: { entity: hung[0], slung: hung[1], body: hung[2] } }),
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
  if (height > 0 && !save) lab.fly(4);
  return lab;
};
