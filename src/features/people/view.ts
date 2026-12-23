import type { Group } from 'three';
import {
  clamp,
  clamp01,
  hashString,
  lerp,
  noise1,
  quat,
  quatToHeading,
  rotate3,
  smoothstep,
  vec3,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { AIRFRAMES, Craft, type Cabin, type CraftData } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { between, Body, type BodyData } from '#features/physics/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import { defineView } from '#view/feature.ts';
import { peopleFor, type Figure } from '#view/figure.ts';
import { solidsFor } from '#view/solid.ts';
import { Person, type PersonData } from './api.ts';

/** Beyond this nobody can tell a person from a post. */
const SEEN = 420;
/** Half the depth of something that can be held in the arms, metres. */
const HALF = 0.125;
/** Seconds a hand stays at the headset for one line on the radio. */
const TALK = 5;

interface Shown {
  readonly name: string;
  readonly figure: Figure;
  /** What they were last seen holding, and the picture of it. */
  holds: string | undefined;
  load: Group | undefined;
  /** Seconds left of talking, and of waving, which starts a moment late. */
  talking: number;
  waving: number;
  readonly late: number;
}

const p = vec3();
const q = quat();
const at = vec3();
const gaze = vec3();

export default defineView({
  id: 'people',
  order: 61,
  async create(ctx) {
    const { stage, assets } = ctx;
    const [people, solids, freight] = await Promise.all([
      peopleFor(stage, assets),
      solidsFor(stage, assets),
      assets.model('places/freight.glb'),
    ]);
    const shown = new Map<Entity, Shown>();

    const show = (e: Entity, who: PersonData): Shown => {
      const old = shown.get(e);
      if (old?.name === who.figure) return old;
      if (old) drop(e, old);
      const s: Shown = {
        name: who.figure,
        figure: people.person(who.figure, who.size),
        holds: undefined,
        load: undefined,
        talking: 0,
        waving: 0,
        late: (hashString(who.who) % 100) / 60,
      };
      shown.set(e, s);
      return s;
    };

    const drop = (e: Entity, s: Shown): void => {
      stage.drop(s.figure.root);
      shown.delete(e);
    };

    /** Puts what somebody holds into their arms, or takes it out again. */
    const hand = (s: Shown, kind: string | undefined): void => {
      if (s.holds === kind) return;
      s.holds = kind;
      if (s.load) stage.drop(s.load);
      s.load = undefined;
      if (kind === undefined) return;
      s.load = solids.build(freight, { reach: { near: true, mid: true }, only: [kind] }).root;
      s.load.position.z = -HALF;
      s.figure.arms.add(s.load);
    };

    return {
      event(e) {
        const { world } = ctx.sim;
        if (e.type === 'radio:say') {
          for (const [id, who] of world.query(Person))
            if (who.who === e.data.who && world.content(SPEAKERS).has(who.who)) show(id, who).talking = TALK;
        }
        if (e.type === 'flight:liftoff' || e.type === 'flight:touchdown') {
          const craft = world.get(e.data.craft, Body)?.p;
          if (craft)
            for (const [id, who] of world.query(Person)) {
              const s = show(id, who);
              if (Math.hypot(craft.x - who.x, craft.z - who.z) < 90) s.waving = 3.2 + s.late;
            }
        }
      },
      frame({ dt, time, alpha, world }) {
        const eye = stage.camera.position;
        const ground = world.use(Ground);
        for (const [e, who] of world.query(Person)) {
          const s = show(e, who);
          const { figure } = s;
          const { doing } = figure;
          s.talking = Math.max(0, s.talking - dt);
          s.waving = Math.max(0, s.waving - dt);
          const seen = Math.hypot(eye.x - who.x, eye.z - who.z) < SEEN;
          if (figure.root.visible !== seen) figure.root.visible = seen;
          if (!seen) continue;
          hand(s, who.holds?.kind);
          doing.hold = who.holds ? 1 : 0;

          const near = nearest(world, who);
          if (near) between(near.body, alpha, p, q);
          const talking = s.talking > 0 ? 1 : 0;
          if (who.aboard && near?.e === who.aboard.craft && near.cabin) {
            sit(figure, who, near.craft, near.cabin, ground.height(who.x, who.z), dt, time, talking);
            figure.frame(dt, time);
            continue;
          }

          const x = lerp(who.x0, who.x, alpha);
          const z = lerp(who.z0, who.z, alpha);
          figure.to(x, who.y ?? ground.height(x, z), z, who.heading, dt);
          const away = near ? Math.hypot(p.x - x, p.z - z) : Infinity;
          const blown = near ? clamp01(near.craft.read.blow * 1.1) * (1 - smoothstep(8, 19, away)) : 0;
          const walks = who.way.length > 0;
          const idle = !who.push && !walks && !who.holds;
          const waves = idle && ((s.waving > 0 && s.waving < 3.2 && away < 90) || who.waves > world.time);
          doing.sit = 0;
          doing.push = who.push ? 1 : 0;
          doing.brace = blown * (who.push || who.holds ? 0.4 : 0.7);
          doing.wave = waves ? 1 : 0;
          doing.listen = talking && !who.push && !who.holds && !waves ? 1 : 0;
          const arms = idle && !waves && !talking && blown < 0.3;
          doing.hips = arms && who.manner === 'hips' ? 1 : 0;
          doing.folded = arms && who.manner === 'folded' ? 1 : 0;
          figure.look = near && away < 400 && !who.push && !walks ? { x: p.x, y: p.y + 0.6, z: p.z } : null;
          figure.frame(dt, time);
        }
        for (const [e, s] of shown) if (!world.has(e, Person)) drop(e, s);
      },
      reset() {
        for (const [e, s] of shown) drop(e, s);
      },
    };
  },
});

/** In a craft: climbing through the door, or sitting and looking about. Uses where the craft is, in `p` and `q`. */
const sit = (
  figure: Figure,
  who: PersonData,
  craft: Readonly<CraftData>,
  cabin: Cabin,
  ground: number,
  dt: number,
  time: number,
  talking: number,
): void => {
  const { seat, side, inside } = who.aboard!;
  const chair = cabin.seats[seat]!;
  const { doing } = figure;
  const heading = quatToHeading(q);
  Object.assign(doing, { push: 0, wave: 0, hips: 0, folded: 0, listen: 0 });
  if (inside < 1) {
    // Up onto the floor by the door, bent low across it, and down into the seat.
    const up = smoothstep(0, 0.36, inside);
    const over = smoothstep(0.3, 0.96, inside);
    at.x = lerp(lerp(side * cabin.step.x, side * 0.82, up), chair.x, over);
    at.z = lerp(cabin.step.z, chair.z, over);
    const y = lerp(ground, p.y + cabin.floor, smoothstep(0.04, 0.24, inside));
    rotate3(at, q, at);
    const out = who.order?.to === 'leave';
    const across = heading - (side * Math.PI) / 2 + (out ? Math.PI : 0);
    const sits = smoothstep(0.72, 0.95, inside);
    figure.to(p.x + at.x, y, p.z + at.z, sits > 0.5 ? heading : across, dt);
    doing.brace = (0.25 + 0.4 * up) * (1 - sits);
    doing.sit = sits;
    figure.look = null;
    return;
  }
  at.x = chair.x;
  at.y = cabin.floor;
  at.z = chair.z;
  rotate3(at, q, at);
  at.x += p.x;
  at.y += p.y;
  at.z += p.z;
  figure.carry(at, q, heading);
  doing.brace = 0;
  doing.sit = 1;
  // Out of the window, ahead, down at the river, and at whoever flies this thing when it shakes.
  const slow = time * 0.13 + seat * 9;
  const turn = clamp(0.4 * Math.sign(chair.x) + noise1(slow, 21) * 1.4, -1.2, 1.2);
  const to = heading + (talking || craft.read.shake > 0.6 ? -Math.sign(chair.x) * 1.1 : turn);
  gaze.x = at.x + Math.sin(to) * 30;
  gaze.y = at.y + 1.2 - 6 * (1 + noise1(slow * 1.7, 22)) * smoothstep(5, 40, craft.read.height);
  gaze.z = at.z - Math.cos(to) * 30;
  figure.look = gaze;
};

interface Near {
  readonly e: Entity;
  readonly craft: Readonly<CraftData>;
  readonly body: Readonly<BodyData>;
  readonly cabin: Cabin | undefined;
}

/** The craft somebody is in, or else the one nearest to them. */
const nearest = (world: World, who: PersonData): Near | undefined => {
  let best: Near | undefined;
  let least = Infinity;
  for (const [e, craft, body] of world.query(Craft, Body)) {
    const far = who.aboard?.craft === e ? -1 : distance(body.p, who);
    if (far >= least) continue;
    least = far;
    best = { e, craft, body, cabin: world.define(AIRFRAMES, craft.airframe).cabin };
  }
  return best;
};
const distance = (a: Readonly<Vec3>, b: PersonData): number => Math.hypot(a.x - b.x, a.z - b.z);
