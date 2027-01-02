import { Box3, type Group, type Object3D } from 'three';
import {
  add3,
  clamp,
  clamp01,
  damp,
  hashString,
  headingToQuat,
  lerp,
  mulQ,
  noise1,
  quat,
  quatToHeading,
  rotate3,
  smoothstep,
  TICK,
  vec3,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { isDark } from '#features/clock/api.ts';
import {
  AIRFRAMES,
  Craft,
  Hanging,
  type Cabin,
  type CraftData,
  type HangingData,
} from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { between, Body, type BodyData } from '#features/physics/api.ts';
import { CLOTHS, underRoof, type Colours } from '#features/places/api.ts';
import { speaker } from '#ui/aside.ts';
import { defineView } from '#view/feature.ts';
import type { Figure } from '#view/figure.ts';
import { peopleFor } from '#view/people.ts';
import { Cloth } from '#view/recolour.ts';
import { solidsFor, type Built } from '#view/solid.ts';
import {
  BRUSH,
  findPerson,
  handOf,
  housed,
  indoors,
  litUp,
  onAir,
  PEOPLE,
  Person,
  POLES,
  rainwear,
  shadeOf,
  SHOVE,
  shoves,
  throughHatch,
  TIP,
  upSteps,
  type Handiwork,
  type PersonData,
} from './api.ts';

/** From so near people look the pilot in the face, and from further off at the machine, metres. */
const FACES = 40;
/** Beyond this nobody can tell a person from a post, and beyond that nobody finds the light they hold up. */
const SEEN = 420;
const SHINES = 1400;
/** The light of one that stands on the ground comes from so much higher up. It is there to see something by. */
const RAISED = 0.36;
/** Where a lantern stands while they need both hands: beside them, and its handle this far up. */
const BESIDE = [-0.62, 0.36, -0.2] as const;
/** Where nobody would stumble over it. */
type Down = readonly [x: number, y: number, z: number];
/** What is in their left hand while they are at work with something in their right. Such a pair is there to make a noise. */
const PAIR: Readonly<Record<string, string>> = { ladle: 'pan' };
/** What they need for such work: in the right hand, and in the left. */
const WITH: Readonly<Partial<Record<Handiwork['does'], readonly [right: string, left?: string]>>> = {
  twist: ['pliers'],
  sup: ['little-spoon', 'bowl'],
  dip: ['little-spoon'],
  shove: ['peel'],
  hoist: ['pole'],
  brush: ['brush', 'paint-pot'],
  bail: ['bucket'],
};
/** Whoever holds a pole up as high as this looks at its tip, and not about. */
const REACHES = 2.3;
/** What somebody holds up or lifts is so far ahead of them, metres, unless they say otherwise. */
const LIFTS = 0.34;
/** A hand stretched out towards something as high as this points at it. In the axes of somebody 1.76 m tall. */
const POINTS = 2.3;
/** And whoever rolls something looks so far ahead, metres, or whoever bails out a boat. */
const AHEAD = 3.4;
const OVERBOARD = 0.95;
/** What somebody without a headset speaks into. It comes out of a pocket, and is back there after so many seconds. */
const HANDSET = 'handset';
const POCKETS = 0.6;
/** Seconds in which somebody pulls a cloth down over something. */
const PULLS = 0.65;
/** How far a board is in the oven: in slowly, a short jerk back that leaves the loaf where it is, and out again. */
const shoved = (time: number): number => {
  const u = (time / SHOVE) % 1;
  if (!shoves(time)) return 0.2 * smoothstep(0, 0.2, u) * smoothstep(1, 0.8, u);
  return smoothstep(0.03, 0.36, u) - 0.35 * smoothstep(0.43, 0.48, u) - 0.65 * smoothstep(0.56, 0.86, u);
};
/** How far a brush is in its pot, and on which side it is on what they paint, from 0 on the left to 1 on the right. */
const painted = (time: number): { dips: number; side: number } => {
  const u = time % BRUSH.round;
  const dips = smoothstep(0, 0.45, u) * (1 - smoothstep(BRUSH.dips - 0.5, BRUSH.dips, u));
  return { dips, side: 0.5 + 0.5 * Math.cos((Math.PI * Math.max(0, u - BRUSH.dips)) / BRUSH.stroke) };
};
/** What is on a brush is that, in the model, and in the pot too. */
const WET = '#e6ddca';
const wet = new Map<string, Colours>();
const inPaint = (colour: string): Colours => {
  const old = wet.get(colour);
  if (old) return old;
  const now = { [WET]: colour };
  wet.set(colour, now);
  return now;
};
/** So close, they hold it up for whoever comes. Whoever shows the way does so much sooner, and swings it until then. */
const ALOFT = 110;
const CALLS = 900;
const STILL = [45, 80] as const;

/** The colours of what somebody wears: what has been dyed since, or what they have always been in. */
const clothes = (world: World, who: string): Colours | undefined =>
  world.content(CLOTHS).get(who)?.(world) ?? world.content(PEOPLE).get(who)?.dyed;

/** A small thing in a hand, and which it is. */
interface Gripped {
  readonly kind: string;
  readonly model: Group;
  /** What is on it that could be another colour. */
  readonly cloth: Cloth;
}
interface Shown {
  readonly name: string;
  readonly dyed: Colours | undefined;
  readonly figure: Figure;
  /** What they were last seen holding, and how, and the picture of it. */
  holds: string | undefined;
  load: Group | undefined;
  /** What is in their right hand. */
  tool: Gripped | undefined;
  /** What goes with it in the left. */
  pair: Gripped | undefined;
  lantern: Built | undefined;
  umbrella: Group | undefined;
  /** How often they had put a foot down by the last picture. */
  footfalls: number;
  /** Seconds left of waving, which starts a moment late. */
  waving: number;
  readonly late: number;
  /** Seconds since they last had something to say. */
  quiet: number;
}

const p = vec3();
const q = quat();
const deck = vec3();
const lean = quat();
const boards = vec3();
const at = vec3();
const gaze = vec3();
const box = new Box3();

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
      const name = (who.coated ? rainwear(ctx.sim.world, who.who).coat : undefined) ?? who.figure;
      const dyed = clothes(ctx.sim.world, who.who);
      if (old?.name === name && old.dyed === dyed) return old;
      if (old) drop(e, old);
      const s: Shown = {
        name,
        dyed,
        figure: people.person(name, who.size, dyed),
        holds: undefined,
        load: undefined,
        tool: undefined,
        pair: undefined,
        lantern: undefined,
        umbrella: undefined,
        footfalls: 0,
        waving: 0,
        late: (hashString(who.who) % 100) / 60,
        quiet: Infinity,
      };
      shown.set(e, s);
      return s;
    };

    const drop = (e: Entity, s: Shown): void => {
      stage.drop(s.figure.root);
      shown.delete(e);
    };

    /** Puts what somebody holds into their arms, or over their shoulder, or takes it away again. */
    const hand = (s: Shown, held: PersonData['holds']): void => {
      const how = held ? `${held.kind} ${held.shouldered}` : undefined;
      if (s.holds === how) return;
      s.holds = how;
      if (s.load) stage.drop(s.load);
      s.load = undefined;
      if (!held) return;
      s.load = solids.build(freight, { reach: { near: true, mid: true }, only: [held.kind] }).root;
      // Its back is against them, however deep it is.
      if (!held.shouldered) s.load.position.z = -box.setFromObject(s.load).max.z;
      (held.shouldered ? s.figure.shoulder : s.figure.arms).add(s.load);
    };

    /** Puts a small thing into a hand, unless it is there already. */
    const grip = (was: Gripped | undefined, kind: string, into: Object3D): Gripped => {
      if (was?.kind === kind) return was;
      if (was) stage.drop(was.model);
      const model = solids.build(freight, { reach: { near: true }, only: [kind] }).root;
      into.add(model);
      return { kind, model, cloth: new Cloth(model) };
    };

    /** A hammer comes down in the last moment before the blow, and goes up again slower. */
    const work = (s: Shown, { hammer, tool, works: both }: PersonData, time: number, dt: number): void => {
      const { doing, job, tool: right, light: left } = s.figure;
      const use = both ? WITH[both.does] : undefined;
      const busy = hammer !== null || use !== undefined;
      const long = tool !== null && POLES[tool] !== undefined;
      const kind = (long ? tool : use?.[0]) ?? (busy ? (tool ?? 'hammer') : HANDSET);
      const has = busy || s.quiet < POCKETS;
      const other = hammer ? PAIR[kind] : use?.[1];
      const had = s.tool?.kind === kind && s.tool.model.visible;
      if (has) s.tool = grip(s.tool, kind, right);
      if (s.tool) s.tool.model.visible = has;
      if (other !== undefined) s.pair = grip(s.pair, other, left);
      if (s.pair) s.pair.model.visible = other !== undefined;
      if (both?.colour !== undefined)
        for (const held of [s.tool, s.pair]) held?.cloth.dye(inPaint(both.colour));
      const works = typeof hammer === 'object' ? hammer : null;
      doing.mend = works && other === undefined ? 1 : 0;
      doing.bang = works && other !== undefined ? 1 : 0;
      doing.bear = hammer === 'carried' && long ? 1 : 0;
      job.long = POLES[kind] ?? 1;
      // Out of the ground, where it stood.
      if (both?.does !== 'hoist') job.stood = false;
      else if (doing.hoist === 0) job.stood = !had;
      if (!works) return;
      job.high = works.high;
      job.blow = Math.max(damp(job.blow, 0, 9, dt), 1 - smoothstep(0, 0.12, Math.max(0, works.next - time)));
    };

    /** Both hands at it. Those that pull a cloth over something come down in the last moments. */
    const both = (s: Shown, { works, holds }: PersonData, time: number, dt: number): void => {
      const { doing, job } = s.figure;
      doing.drape = works?.does === 'drape' ? 1 : 0;
      doing.haul = works?.does === 'haul' ? 1 : 0;
      doing.twist = works?.does === 'twist' ? 1 : 0;
      doing.lift = works?.does === 'lift' ? 1 : 0;
      doing.sup = works?.does === 'sup' ? 1 : 0;
      doing.dip = works?.does === 'dip' ? 1 : 0;
      doing.shove = works?.does === 'shove' ? 1 : 0;
      doing.hoist = works?.does === 'hoist' ? 1 : 0;
      doing.brush = works?.does === 'brush' ? 1 : 0;
      doing.roll = works?.does === 'roll' ? 1 : 0;
      doing.bail = works?.does === 'bail' ? 1 : 0;
      doing.reach = 0;
      job.wide = works?.wide ?? holds?.wide ?? 0;
      job.ahead = works?.ahead ?? LIFTS;
      if (!works) return;
      const carried = works.does === 'brush' && works.high === 0;
      if (!carried) job.high = works.high;
      job.turned = works.turned ?? 0;
      job.right = works.right === true;
      if (doing.brush) {
        const { dips, side } = painted(time);
        job.dips = damp(job.dips, carried ? 1 : dips, 18, dt);
        job.blow = side;
      } else job.blow = doing.shove ? shoved(time) : 1 - smoothstep(0.1, PULLS, works.until - time);
    };

    /** Gives them a lantern, puts it down beside them, or takes it away. */
    const carry = (s: Shown, where: 'hand' | Down | undefined): void => {
      if (where && !s.lantern)
        s.lantern = solids.build(freight, { reach: { near: true }, only: ['lantern'] });
      if (!s.lantern) return;
      const { root: model, lamps } = s.lantern;
      model.visible = where !== undefined;
      const { root, light } = s.figure;
      if (where === 'hand' && model.parent !== light) {
        light.add(model);
        model.position.set(0, 0, 0);
        for (const lamp of lamps.values()) lamp.lift = 0;
      } else if (where && where !== 'hand') {
        if (model.parent !== root) root.add(model);
        model.position.set(...where);
        for (const lamp of lamps.values()) lamp.lift = RAISED;
      }
    };

    /** Puts an umbrella up over them, or away. */
    const cover = (s: Shown, up: boolean, kind = 'umbrella'): void => {
      if (up && !s.umbrella) {
        s.umbrella = solids.build(freight, { reach: { near: true, mid: true }, only: [kind] }).root;
        s.figure.light.add(s.umbrella);
      }
      if (s.umbrella) s.umbrella.visible = up;
    };

    return {
      event(e) {
        const { world } = ctx.sim;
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
        const dark = isDark(world);
        stage.footfalls.length = 0;
        for (const [e, who] of world.query(Person)) {
          const s = show(e, who);
          const { figure } = s;
          const { doing } = figure;
          s.waving = Math.max(0, s.waving - dt);
          const seen =
            Math.hypot(eye.x - who.x, eye.z - who.z) < (who.beacon || who.shows ? SHINES : SEEN) &&
            who.rests !== 'lies' &&
            !indoors(world, who);
          if (figure.root.visible !== seen) figure.root.visible = seen;
          if (!seen) continue;
          const lights = throughHatch(world, who);
          figure.room.set(lights?.x ?? 0, 0, lights?.z ?? 0, lights?.open ?? 1);
          hand(s, who.holds);
          const full = who.holds !== null && !who.holds.shouldered;
          doing.hold = full ? 1 : 0;
          s.quiet = doing.speak > 0 ? 0 : s.quiet + dt;
          work(s, who, world.time, dt);
          both(s, who, world.time, dt);
          if (who.hand) {
            doing.reach = 1;
            Object.assign(figure.job.at, who.hand);
          }

          const near = nearest(world, who);
          if (near) between(near.body, alpha, p, q);
          const talking = speaker.value === who.who ? 1 : 0;
          const chats = (who.chats ?? 0) > world.time;
          doing.talk = talking || chats ? 1 : 0;
          if (who.aboard && near?.e === who.aboard.craft && near.cabin) {
            carry(s, undefined);
            cover(s, false);
            const stands = ground.height(who.x, who.z, near.body.p.y);
            const c = near.cabin;
            if (who.aboard.watch && c.watch)
              keepWatch(figure, who, near.craft, c, c.watch, stands, world.get(near.e, Hanging), dt, time);
            else sit(figure, who, near.craft, c, stands, dt, time, talking);
            figure.frame(dt, time);
            continue;
          }

          let x = lerp(who.x0, who.x, alpha);
          let z = lerp(who.z0, who.z, alpha);
          let y = who.y ?? ground.height(x, z) + upSteps(world, who, { x, z });
          const floats = who.deck && world.get(who.deck.on, Body);
          if (who.deck && floats) {
            between(floats, alpha, deck, lean);
            rotate3(boards, lean, who.deck);
            [x, y, z] = [deck.x + boards.x, deck.y + boards.y, deck.z + boards.z];
            const k = dt / TICK;
            figure.to(x, y, z, who.heading, dt, { x: (who.x - who.x0) * k, z: (who.z - who.z0) * k });
          } else figure.to(x, y, z, who.heading, dt);
          if (figure.footfalls !== s.footfalls) {
            s.footfalls = figure.footfalls;
            const pace = Math.hypot(who.x - who.x0, who.z - who.z0) / TICK;
            if (who.climbs === null && pace > 0.2) stage.footfalls.push({ x, y, z, pace });
          }
          const away = near ? Math.hypot(p.x - x, p.z - z) : Infinity;
          const blown = near ? clamp01(near.craft.read.blow * 1.1) * (1 - smoothstep(8, 19, away)) : 0;
          const walks = who.way.length > 0;
          const climbs = who.climbs !== null;
          const idle =
            !who.push && !walks && !full && !who.hammer && !who.works && !who.hand && !climbs && !who.rests;
          doing.climb = climbs ? 1 : 0;
          if (who.climbs !== null) figure.job.rung = who.climbs;
          doing.hug = who.hugs > world.time ? 1 : 0;
          const waves = idle && ((s.waving > 0 && s.waving < 3.2 && away < 90) || who.waves > world.time);
          doing.sit = who.rests === 'sits' ? 1 : 0;
          doing.doze = 0;
          doing.push = who.push ? 1 : 0;
          // Whoever shows a helicopter where to land does not let go of the light when it blows on them.
          const calls =
            (who.beacon || who.shows === true) && idle && away < CALLS && near?.craft.read.landed === false;
          doing.brace = blown * (who.push || full || calls ? 0.4 : 0.7) * (who.works || climbs ? 0 : 1);
          doing.wave = waves ? 1 : 0;
          doing.steady = who.holds?.shouldered && !waves && !who.works ? 1 : 0;
          // Nobody needs one where a lamp burns, and nobody has a hand free for it behind the cart. One that shows the way
          // burns at any hour, also where they have put it down.
          const lit = who.beacon
            ? !full || who.lamp !== null
            : dark && !who.push && !full && !climbs && !litUp(world, who) && !housed(world, who);
          const taken =
            doing.mend > 0 || doing.bang > 0 || doing.hug > 0 || who.works !== null || who.lamp !== null;
          carry(s, !lit ? undefined : taken ? (who.lamp ? down(who, { x, y, z }, ground) : BESIDE) : 'hand');
          doing.lantern = lit && !taken ? 1 : 0;
          // Not under a roof, and not where the rotor would turn it inside out.
          const under =
            (who.wet > world.time || who.shows === true) &&
            rainwear(world, who.who).umbrella === true &&
            // Nor for somebody who is running about with something to do.
            (who.busy === null || (who.way.length === 0 && who.holds === null)) &&
            !who.push &&
            !full &&
            !climbs &&
            !lit &&
            !taken &&
            (blown < 0.2 || calls) &&
            !underRoof(world, who.x, who.z);
          cover(s, under, shadeOf(world, who.who));
          // High up, and from side to side, so that one sees it move from far off.
          const flags = under && calls && who.shows === true;
          doing.umbrella = under && !flags ? 1 : 0;
          const comes = idle && away < ALOFT && near?.craft.read.landed === false;
          doing.aloft = flags ? 1 : doing.lantern * (calls ? 1 : comes ? 1 - blown : 0);
          doing.signal = calls ? smoothstep(...STILL, away) : 0;
          // With a light or an umbrella in one hand there is still another for the radio.
          const free = talking > 0 && !who.push && !full && !climbs && !taken && !waves;
          doing.listen = free && figure.headset && !lit && !under ? 1 : 0;
          const heard = onAir(world, who.who);
          doing.speak = free && heard && !figure.headset && !who.hammer && !who.hand ? 1 : 0;
          const arms = idle && !waves && !talking && blown < 0.3 && !lit && !under;
          doing.hips = arms && who.manner === 'hips' ? 1 : 0;
          doing.folded = arms && who.manner === 'folded' ? 1 : 0;
          doing.tell = (arms && chats) || (free && !heard && !who.hammer && !who.hand) ? 1 : 0;
          figure.look = null;
          const other = who.looks === null ? undefined : findPerson(world, who.looks);
          if (other)
            figure.look = {
              x: other.x,
              y: (other.y ?? ground.height(other.x, other.z)) + 1.62 * (other.size ?? 1),
              z: other.z,
            };
          else if (who.hand && who.hand.y > POINTS) figure.look = handOf(who, y);
          else if (
            Math.max(doing.mend, doing.twist, doing.haul, doing.dip, doing.shove, doing.brush) > 0 ||
            (doing.lift > 0 && figure.job.high < 0.8) ||
            (doing.hoist > 0 && figure.job.high > REACHES) ||
            Math.max(doing.roll, doing.bail) > 0
          ) {
            // Into the oven, up along a pole, to where a drum is going to roll, or at what their hands are on.
            const off = doing.shove
              ? 1.3
              : doing.hoist
                ? -TIP.z
                : doing.roll
                  ? AHEAD
                  : doing.bail
                    ? OVERBOARD
                    : 0.52;
            figure.look = {
              x: x + Math.sin(who.heading) * off,
              y: y + (doing.roll ? 0 : figure.job.high),
              z: z - Math.cos(who.heading) * off,
            };
          } else if (near && away < 400 && !who.push && !walks && !climbs && !doing.sup)
            figure.look = near.cabin && away < FACES ? add3(gaze, rotate3(gaze, q, near.cabin.pilot), p) : p;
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

/** Where their lantern stands on the ground, seen from where they are now. It stays there while they move. */
const down = (
  { lamp, heading }: PersonData,
  { x, y, z }: Readonly<Vec3>,
  ground: { height(x: number, z: number, from?: number): number },
): Down => {
  const dx = (lamp?.x ?? x) - x;
  const dz = (lamp?.z ?? z) - z;
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  return [dx * cos + dz * sin, ground.height(x + dx, z + dz, y) - y + BESIDE[1], dz * cos - dx * sin];
};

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
  Object.assign(doing, { push: 0, wave: 0, hips: 0, folded: 0, listen: 0, speak: 0 });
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
  doing.doze = who.drowsy ?? 0;
  // Out of the window, ahead, down at the river, and at whoever flies this thing when it shakes.
  const slow = time * 0.13 + seat * 9;
  const turn = clamp(0.4 * Math.sign(chair.x) + noise1(slow, 21) * 1.4, -1.2, 1.2);
  const to = heading + (talking || craft.read.shake > 0.6 ? -Math.sign(chair.x) * 1.1 : turn);
  gaze.x = at.x + Math.sin(to) * 30;
  gaze.y = at.y + 1.2 - 6 * (1 + noise1(slow * 1.7, 22)) * smoothstep(5, 40, craft.read.height);
  gaze.z = at.z - Math.cos(to) * 30;
  figure.look = gaze;
};

/** From the cushion somebody sits on down to the floor under their feet, metres. */
const CUSHION = 0.44;
/** What the right hand holds on to in the open door: the post in front of it. In their own axes. */
const POST: Vec3 = { x: 0.3, y: 1.24, z: -0.16 };
/** The way somebody faces who sits in the left-hand door, seen from the pilot. */
const LEFT = headingToQuat(-Math.PI / 2);

/** In a craft to look down for its pilot: a hop up onto the edge of the floor, there in the door, or back on their seat. */
const keepWatch = (
  figure: Figure,
  who: PersonData,
  craft: Readonly<CraftData>,
  cabin: Cabin,
  { seat, sill }: NonNullable<Cabin['watch']>,
  ground: number,
  hangs: Readonly<HangingData> | undefined,
  dt: number,
  time: number,
): void => {
  const { inside } = who.aboard!;
  const out = who.aboard!.watch!.at;
  const { doing } = figure;
  const heading = quatToHeading(q);
  Object.assign(doing, { push: 0, wave: 0, hips: 0, folded: 0, listen: 0, speak: 0, brace: 0 });
  if (inside < 1) {
    // They turn their back to it, and sit down on the edge.
    const up = smoothstep(0.3, 0.85, inside);
    at.x = lerp(-cabin.step.x, sill.x, smoothstep(0.1, 0.8, inside));
    at.z = lerp(cabin.step.z, sill.z, inside);
    rotate3(at, q, at);
    const turn = lerp(0.5, -0.5, smoothstep(0, 0.6, inside)) * Math.PI;
    const y = lerp(ground, p.y + sill.y - CUSHION, up);
    figure.to(p.x + at.x, y, p.z + at.z, heading + turn, dt);
    doing.sit = smoothstep(0.4, 0.9, inside);
    doing.peer = 0;
    figure.look = null;
    return;
  }
  // Across the floor first, and then the legs go over the edge.
  const over = smoothstep(0, 0.75, out);
  const drops = smoothstep(0.45, 1, out);
  at.x = lerp(seat.x, sill.x, over);
  at.y = lerp(seat.y, sill.y, drops) - CUSHION;
  at.z = lerp(seat.z, sill.z, over);
  add3(at, rotate3(at, q, at), p);
  figure.carry(at, mulQ(q, LEFT), heading - Math.PI / 2);
  const { read } = craft;
  const low = read.landed ? 0 : smoothstep(0.7, 1, out);
  doing.sit = 1;
  doing.peer = low;
  doing.reach = low;
  Object.assign(figure.job.at, POST);
  const slow = time * 0.13 + 4;
  if (low > 0.5 && hangs) {
    // At what hangs there.
    gaze.x = p.x + hangs.off.x;
    gaze.y = p.y + hangs.off.y;
    gaze.z = p.z + hangs.off.z;
  } else if (low > 0.5) {
    // At the skid, at what is under it, and at the tail.
    gaze.x = -1.9;
    gaze.y = -2 - read.height;
    gaze.z = -1 + 1.5 * noise1(slow * 2.3, 22) + 7 * Math.max(0, noise1(slow * 1.6, 23) - 0.35);
    add3(gaze, rotate3(gaze, q, gaze), p);
  } else {
    const to = heading - Math.PI / 2 + noise1(slow, 21) * 1.1;
    gaze.x = at.x + Math.sin(to) * 30;
    gaze.y = at.y + 1.2 - 8 * (1 + noise1(slow * 1.7, 22)) * smoothstep(5, 40, read.height);
    gaze.z = at.z - Math.cos(to) * 30;
  }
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
