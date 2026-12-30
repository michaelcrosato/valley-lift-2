import {
  add3,
  clamp,
  damp,
  defineSim,
  len3,
  lerp,
  noise1,
  quatToHeading,
  rotate3,
  set3,
  smoothstep,
  TAU,
  TICK,
  unrotate3,
  vec3,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { Ground, type GroundService } from '#features/ground/api.ts';
import { Body, centreOf, Physics, push, speedAt, turn, type BodyData } from '#features/physics/api.ts';
import { airDensity, windAt } from '#features/weather/api.ts';
import {
  AIRFRAMES,
  crash,
  Craft,
  Guide,
  Hanging,
  hurt,
  perchedOn,
  Pilot,
  playerCraft,
  setEngine,
  totalMass,
  type Airframe,
  type CraftData,
  type CrashCause,
} from './api.ts';
import { flyLevers, LIFTS } from './sim/assist.ts';
import { newPush, stepRotor, type Air, type Push } from './sim/rotor.ts';
import { clearance, stepSkids, type Footing } from './sim/skids.ts';

/** Working values for one craft. Worked out again every tick, so never saved. */
interface Scratch {
  readonly push: Push;
  readonly air: Air;
  readonly foot: Footing;
  height: number;
  /** Seconds since any skid last touched. */
  off: number;
  /** What is left of the last knock, 0 to 1. */
  jolt: number;
  /** Above 0 it has one skid on something and nothing under the other: seconds until it would no longer count. */
  perch: number;
  /** How hard what it stands on turns it over, as the help knows it. */
  tips: number;
  /** How fast it went a tick ago, and how its speed has been changing for the last moment, up and to the right. */
  was: Vec3 | null;
  rise: number;
  slide: number;
  /** When the wreck last hit something, and how hard. */
  struck: number;
  blow: number;
  /** What the help believes a load on a line to pull with. */
  felt: Vec3 | null;
}
const scratches = new WeakMap<World, Map<Entity, Scratch>>();
const scratch = (world: World, e: Entity): Scratch => {
  let map = scratches.get(world);
  if (!map) scratches.set(world, (map = new Map<Entity, Scratch>()));
  let s = map.get(e);
  if (!s) {
    s = {
      push: newPush(),
      air: { u: vec3(), wind: vec3(), noseDown: 0, rollRight: 0, density: 1.2, height: 50 },
      foot: { load: 0, touching: 0, into: 0, drift: 0, tips: 0 },
      height: 0,
      off: 0,
      jolt: 0,
      perch: 0,
      tips: 0,
      was: null,
      rise: 0,
      slide: 0,
      struck: -1,
      blow: 0,
      felt: null,
    };
    map.set(e, s);
  }
  return s;
};

const each = (
  world: World,
  run: (e: Entity, c: CraftData, b: BodyData, a: Airframe, s: Scratch) => void,
): void => {
  for (const [e, c, b] of world.query(Craft, Body))
    run(e, c, b, world.define(AIRFRAMES, c.airframe), scratch(world, e));
};

/** So many seconds may a skid be off a wall and still be on it. */
const HOPS = 0.4;
/** And how soon the help knows how hard it leans on that, 1/s. */
const FELT = 12;

/** Landing speeds, straight down in m/s. */
export const SOFT = 1.4;
export const HARD = 3;
const BREAKS = 6.2;
/** Share of the lift that broken blades still have. */
const STUBS = 0.03;

const a1 = vec3();
const a2 = vec3();
const a3 = vec3();
const wind = vec3();
const NOTHING: Readonly<Vec3> = vec3();

/** Fuel, starting, stopping, and the governor that keeps the rotor at its speed. */
const engine = (world: World, dt: number): void =>
  each(world, (e, c, _b, a) => {
    c.since += dt;
    const { rotor } = c;
    const full = a.engine.power / a.rotor.speed;
    const load = Math.max(0, rotor.torque) + 0.055 * full * (rotor.speed / a.rotor.speed) ** 2;
    let want = 0;
    if (c.engine === 'starting') {
      const t = c.since / a.engine.startSeconds;
      // The turbine lights first. Then the blades start to move, slowly, and gather speed.
      const aim = a.rotor.speed * smoothstep(0.1, 1, t);
      want = clamp(load + (aim - rotor.speed) * a.rotor.inertia * 1.6, 0, full * 0.6);
      if (rotor.speed > a.rotor.speed * 0.985) setEngine(world, e, c, 'running');
    } else if (c.engine === 'running') {
      want = clamp(load + (a.rotor.speed - rotor.speed) * a.rotor.inertia * 2.2, 0, full * 1.12);
    }
    if (c.fuel <= 0 && (c.engine === 'running' || c.engine === 'starting'))
      setEngine(world, e, c, 'stopping');
    if (c.engine === 'stopping' && rotor.speed < 0.4) setEngine(world, e, c, 'off');
    c.drive += (want - c.drive) * (1 - Math.exp(-dt / 0.22));
    if (c.engine === 'off' || c.engine === 'stopping') c.drive = damp(c.drive, 0, 5, dt);

    // The rotor brake is for the ground. In the air a dead engine lets the blades turn freely.
    const brake = c.wrecked
      ? 40000
      : c.read.landed && (c.engine === 'off' || c.engine === 'stopping')
        ? 500 + 1500 * (1 - smoothstep(0, 12, rotor.speed))
        : 0;
    const before = rotor.speed;
    rotor.speed = Math.max(
      0,
      rotor.speed +
        ((c.drive - rotor.torque - 0.055 * full * (rotor.speed / a.rotor.speed) ** 2 - brake) /
          a.rotor.inertia) *
          dt,
    );
    if (rotor.speed < 0.02 && c.drive < 1) rotor.speed = 0;
    rotor.speed = Math.min(rotor.speed, a.rotor.speed * 1.18);
    const turned = ((before + rotor.speed) / 2) * dt;
    rotor.angle = (rotor.angle + turned) % TAU;
    c.tail.angle = (c.tail.angle + turned * a.tail.gearing) % TAU;
    if (c.engine === 'running' || c.engine === 'starting')
      c.fuel = Math.max(0, c.fuel - (a.engine.idleBurn + c.drive * rotor.speed * a.engine.burn) * dt);
  });

/** Weight and balance follow the fuel and the load. */
const weigh = (world: World): void =>
  each(world, (_e, c, b, a) => {
    b.mass = totalMass(a, c);
    const share = c.load / b.mass;
    b.com.x = a.centre.x;
    b.com.y = a.centre.y - share * 0.25;
    b.com.z = a.centre.z + share * c.loadAt;
    b.inertia.x = a.inertia.x + c.load * 1.1;
    b.inertia.y = a.inertia.y + c.load * 1.2;
    b.inertia.z = a.inertia.z + c.load * 0.5;
  });

const levers = (world: World, dt: number): void =>
  each(world, (e, c, b, a, s) => {
    if (c.wrecked) return;
    const hangs = world.get(e, Hanging);
    const { felt } = s;
    const { x, y, z } = hangs?.pull ?? NOTHING;
    if (felt) set3(felt, damp(felt.x, x, LIFTS, dt), damp(felt.y, y, LIFTS, dt), damp(felt.z, z, LIFTS, dt));
    // In a game that was saved in the air it is there from the start.
    else if (hangs) s.felt = vec3(x, y, z);
    if (c.engine === 'off') {
      c.lever.collective = damp(c.lever.collective, a.rotor.pitchMin, 3, dt);
      c.lever.forward = damp(c.lever.forward, 0, 3, dt);
      c.lever.right = damp(c.lever.right, 0, 3, dt);
      return;
    }
    // A skid that hops on a wall has not left it yet.
    s.perch = perchedOn(world, c, b) === 0 ? (s.foot.touching > 0 ? 0 : s.perch - dt) : HOPS;
    flyLevers(
      a,
      c,
      b,
      {
        push: s.push,
        density: s.air.density,
        height: s.height,
        standing: clamp(s.foot.load / (b.mass * 9.81), 0, 1),
        touching: s.foot.touching > 0,
        perched: s.perch > 0,
        tips: (s.tips = damp(s.tips, s.foot.tips, FELT, dt)),
        guide: world.get(e, Guide),
        hangs,
        felt: s.felt ?? NOTHING,
      },
      dt,
    );
  });

/** Every force the air puts on it. */
const forces = (world: World, dt: number): void => {
  const ground = world.use(Ground);
  each(world, (_e, c, b, a, s) => {
    const { air } = s;
    windAt(wind, world, b.p);
    air.density = airDensity(b.p.y);
    unrotate3(a1, b.q, b.w);
    air.noseDown = -a1.x;
    air.rollRight = -a1.z;
    // The disc is wide enough for a gust to lift one side of it and not the other. To the blades that is the same as if
    // it was rolling.
    const far = a.rotor.radius * 0.7;
    const gust = (x: number, z: number): number => {
      add3(a1, rotate3(a1, b.q, set3(a1, x, 0, z)), b.p);
      return (windAt(a2, world, a1).y - wind.y) / far;
    };
    air.rollRight += gust(far, 0);
    air.noseDown += gust(0, -far);

    // Main rotor.
    add3(a1, rotate3(a1, b.q, a.rotor.hub), b.p);
    air.height = above(ground, a1, a.rotor.radius);
    speedAt(a2, b, a1);
    set3(a2, a2.x - wind.x, a2.y - wind.y, a2.z - wind.z);
    unrotate3(air.u, b.q, a2);
    unrotate3(air.wind, b.q, wind);
    stepRotor(a.rotor, c.rotor, c.lever, air, dt, s.push);
    if (c.wrecked) {
      for (const v of [s.push.force, s.push.torque]) set3(v, v.x * STUBS, v.y * STUBS, v.z * STUBS);
      c.rotor.thrust *= STUBS;
      c.rotor.torque *= STUBS;
      s.push.vortex = 0;
    }
    if (s.push.vortex > 0) {
      // Rough and uneven in its own downwash.
      const t = world.time;
      const k = s.push.vortex * c.rotor.thrust;
      s.push.force.y += k * 0.09 * Math.sin(t * 11.3) * Math.sin(t * 2.9);
      s.push.torque.x += k * 0.12 * Math.sin(t * 7.1 + 1);
      s.push.torque.z += k * 0.1 * Math.sin(t * 9.7);
    }
    // A bent one pulls, now this way and now that, and never for long.
    const bent = smoothstep(0.75, 0, c.condition) * c.rotor.thrust;
    if (bent > 0) {
      const t = world.time;
      s.push.torque.x += bent * 0.11 * noise1(t * 0.55, 31);
      s.push.torque.y += bent * 0.1 * noise1(t * 0.45, 32);
      s.push.torque.z += bent * 0.075 * noise1(t * 0.7, 33);
    }
    push(b, rotate3(a3, b.q, s.push.force), a1);
    // The engine turns the rotor one way, so the body wants to go the other.
    s.push.torque.y -= c.drive;
    turn(b, rotate3(a3, b.q, s.push.torque));

    // Tail rotor.
    const spin = c.wrecked ? 0 : (c.rotor.speed / a.rotor.speed) ** 2;
    add3(a1, rotate3(a1, b.q, a.tail.at), b.p);
    speedAt(a2, b, a1);
    set3(a2, a2.x - wind.x, a2.y - wind.y, a2.z - wind.z);
    unrotate3(a2, b.q, a2);
    c.tail.thrust =
      clamp(
        c.lever.pedal * a.tail.thrustMax - a2.x * a.tail.damping,
        -a.tail.thrustMax,
        a.tail.thrustMax * 1.15,
      ) * spin;
    push(b, rotate3(a3, b.q, set3(a3, c.tail.thrust, 0, 0)), a1);

    // Fin and stabiliser: small wings that keep the nose ahead of the tail.
    const wing = (at: typeof a.fin.at, area: number, axis: 'x' | 'y', angle: number): void => {
      add3(a1, rotate3(a1, b.q, at), b.p);
      speedAt(a2, b, a1);
      set3(a2, a2.x - wind.x, a2.y - wind.y, a2.z - wind.z);
      unrotate3(a2, b.q, a2);
      const ahead = Math.abs(a2.z);
      const slip = clamp(Math.atan2(-a2[axis], Math.max(ahead, 1)) + angle, -0.33, 0.33);
      const lift = 0.5 * air.density * (ahead * ahead + a2[axis] ** 2) * area * 3.2 * slip;
      push(b, rotate3(a3, b.q, axis === 'x' ? set3(a3, lift, 0, 0) : set3(a3, 0, lift, 0)), a1);
    };
    wing(a.fin.at, a.fin.area, 'x', 0);
    wing(a.stabiliser.at, a.stabiliser.area, 'y', a.stabiliser.angle);

    // The body itself: a brick, and its own downwash pushes on it from above.
    set3(a2, b.v.x - wind.x, b.v.y - wind.y, b.v.z - wind.z);
    unrotate3(a2, b.q, a2);
    c.read.airspeed = Math.hypot(a2.x, a2.z);
    a2.y += c.rotor.inflow * 1.4 * s.push.cushion ** 3 * (1 - smoothstep(4, 16, c.read.airspeed));
    const k = -0.5 * air.density * len3(a2);
    set3(a3, a2.x * a.drag.x * k, a2.y * a.drag.y * k, a2.z * a.drag.z * k);
    push(b, rotate3(a3, b.q, a3), centreOf(a1, b));
  });
};

const footing = (world: World): void => {
  const ground = world.use(Ground);
  each(world, (_e, c, b, a, s) => stepSkids(a, c, b, ground, s.foot));
};

/** A wreck hits something. It says so once, however many parts of it do. */
const strike = (world: World, e: Entity, speed: number): void => {
  const s = scratch(world, e);
  // What crumples does not bounce.
  const b = world.get(e, Body);
  if (b && b.v.y > 1) b.v.y = 1 + (b.v.y - 1) * 0.25;
  if (speed < 1) return;
  // The tip of the tail may touch a moment before all of it comes down. That is a blow of its own.
  if (s.struck >= 0 && world.time - s.struck < 0.3 && speed < s.blow * 1.6 + 2) return;
  s.struck = world.time;
  s.blow = speed;
  world.emit('flight:impact', { craft: e, speed });
};

/** Where the cushion under a rotor is measured: the middle and four spots around it, in shares of its radius. */
const SPOTS = [
  [0, 0],
  [0.65, 0],
  [-0.65, 0],
  [0, 0.65],
  [0, -0.65],
] as const;
/** How high a rotor is above what is under it, as its cushion feels it. Beside a narrow floor half of that runs off. */
const above = (ground: GroundService, hub: Vec3, radius: number): number => {
  let near = 0;
  for (const [x, z] of SPOTS) {
    const high = hub.y - ground.top(hub.x + x * radius, hub.z + z * radius, hub.y);
    near += 1 / Math.max(high, 1) ** 2;
  }
  return Math.sqrt(SPOTS.length / near);
};

/** Earth and water hold on to a wreck: nothing about it rolls or slides well any more. */
const drag = (world: World): void => {
  const ground = world.use(Ground);
  each(world, (_e, c, b) => {
    if (!c.wrecked) return;
    const hold = (slow: number, turning: number, lift: number): void => {
      set3(a1, b.v.x * slow, b.v.y * slow + lift, b.v.z * slow);
      push(b, set3(a1, a1.x * b.mass, a1.y * b.mass, a1.z * b.mass), centreOf(a2, b));
      const k = turning * b.inertia.z;
      turn(b, set3(a1, b.w.x * k, b.w.y * k, b.w.z * k));
    };
    const level = ground.water(b.p.x, b.p.z);
    const deep = level === undefined ? 0 : clamp((level + 0.7 - b.p.y) / 1.6, 0, 1);
    // Water stops what is fast and lets through what is slow. The cabin floats until it has filled.
    const air = lerp(14, 5.5, smoothstep(2, 9, c.since));
    if (deep > 0) hold(-(1.8 + 0.9 * len3(b.v)) * deep, -4 * deep, air * deep);
    // On its belly or on its side, its middle is little more than a metre up.
    if (b.p.y - ground.height(b.p.x, b.p.z, b.p.y) > 1.8) return;
    hold(-5 / Math.max(len3(b.v), 1), -4 * smoothstep(0.4, 2, len3(b.w)), 0);
    // Lying over, what is left of its blades is stuck in the earth.
    rotate3(a1, b.q, set3(a1, 0, 1, 0));
    if (a1.y < 0.8) c.rotor.speed *= 0.9;
  });
};

/** What the instruments show, and what just happened to it. */
const readings = (world: World, dt: number): void => {
  const ground = world.use(Ground);
  each(world, (e, c, b, a, s) => {
    const r = c.read;
    const { foot, push: p } = s;
    s.height = clearance(a, b, ground);
    r.height = Math.max(0, s.height);
    r.climb = b.v.y;
    r.speed = Math.hypot(b.v.x, b.v.z);
    r.heading = quatToHeading(b.q);
    rotate3(a1, b.q, set3(a1, 0, 0, -1));
    r.pitch = Math.asin(clamp(a1.y, -1, 1));
    rotate3(a1, b.q, set3(a1, 1, 0, 0));
    rotate3(a2, b.q, set3(a2, 0, 1, 0));
    r.roll = Math.atan2(-a1.y, a2.y);
    r.torque = (c.drive * a.rotor.speed) / a.engine.power;
    r.rotor = c.rotor.speed / a.rotor.speed;
    r.weight = b.mass / a.grossMax;
    r.vortex = p.vortex;

    // Rattles: leaving the hover, sinking in its own wash, pushing too hard or too fast, and a slow rotor.
    const spin = r.rotor;
    const lift = clamp(c.rotor.thrust / (b.mass * 9.81), 0, 1.5);
    const passing = smoothstep(0.024, 0.045, p.advance) * smoothstep(0.1, 0.06, p.advance) * lift * spin;
    r.passing = damp(r.passing, passing, 6, dt);
    const fast = smoothstep(0.27, 0.34, p.advance) * smoothstep(0.7, 0.9, spin) * 0.6;
    const hard = smoothstep(1, 1.12, r.torque) * 0.35;
    const slowSpin = smoothstep(0.12, 0.3, spin) * smoothstep(0.75, 0.4, spin) * 0.35;
    // What is broken goes round with the rotor and will not lie still.
    const loose = (1 - c.condition) ** 1.2 * 0.5 * spin;
    s.jolt = damp(s.jolt, 0, 3.2, dt);
    const shake = 0.055 * spin + passing * 0.42 + fast + hard + slowSpin + p.vortex * 0.8 + loose + s.jolt;
    r.shake = damp(r.shake, Math.min(1, shake), s.jolt > 0.1 ? 30 : 6, dt);

    // What the seat feels: how its speed changes, less how it has been changing for a while.
    rotate3(a1, b.q, set3(a1, 1, 0, 0));
    s.was ??= { ...b.v };
    const fell = -s.was.y;
    const rise = (b.v.y - s.was.y) / dt;
    const slide = ((b.v.x - s.was.x) * a1.x + (b.v.z - s.was.z) * a1.z) / dt;
    Object.assign(s.was, b.v);
    s.rise = damp(s.rise, rise, 1.6, dt);
    s.slide = damp(s.slide, slide, 1.6, dt);
    const free = foot.touching === 0 && !c.wrecked;
    r.bump = damp(r.bump, free ? clamp(rise - s.rise, -12, 12) : 0, 24, dt);
    r.sway = damp(r.sway, free ? clamp(slide - s.slide, -12, 12) : 0, 24, dt);

    // Air it blows at the ground.
    r.blow = clamp((p.hover / 9.5) * spin * lift, 0, 1.3) * (1 - smoothstep(7, 18, r.speed));
    r.wash = r.blow * Math.exp(-((s.air.height / (a.rotor.radius * 1.9)) ** 2));

    if (foot.touching > 0) {
      if (r.airborneFor > 0.35 && !c.wrecked) {
        const speed = foot.into;
        world.emit('flight:touchdown', {
          craft: e,
          speed,
          drift: foot.drift,
          grade: speed < SOFT && foot.drift < 2.5 ? 'soft' : speed < HARD && foot.drift < 5 ? 'firm' : 'hard',
          aloft: r.airborneFor,
        });
        if (speed > BREAKS || foot.drift > 14 || Math.abs(r.roll) > 0.75 || Math.abs(r.pitch) > 0.8)
          crash(world, e, c, 'ground');
        else if (speed > HARD) hurt(world, e, ((speed - HARD) / (BREAKS - HARD)) * 0.6 + 0.05, 'ground');
      }
      // The corner of a tumbling wreck that touches first may be on its way up. The rest of it is not.
      if (c.wrecked && s.off > 0.2) strike(world, e, Math.max(foot.into, fell));
      s.off = 0;
    } else {
      if (s.off <= 0.35 && s.off + dt > 0.35) world.emit('flight:liftoff', { craft: e });
      s.off += dt;
    }
    const down = foot.load > b.mass * 9.81 * 0.6 && r.speed < 0.4 && Math.abs(b.v.y) < 0.3;
    if (down) {
      r.landedFor += dt;
      if (!r.landed && r.landedFor > 0.5) {
        r.landed = true;
        world.emit('flight:landed', { craft: e });
      }
    } else if (foot.touching === 0) {
      r.landed = false;
      r.landedFor = 0;
    }
    r.airborneFor = foot.touching === 0 ? r.airborneFor + dt : 0;
  });
};

/** Blades and water do not forgive. */
const strikes = (world: World): void => {
  const ground = world.use(Ground);
  const physics = world.use(Physics);
  each(world, (e, c, b, a) => {
    if (c.wrecked) return;
    const under = ground.water(b.p.x, b.p.z);
    if (under !== undefined && b.p.y + a.skids.points[0]!.y * 0.35 < under) {
      crash(world, e, c, 'water');
      strike(world, e, len3(b.v));
      return;
    }
    if (c.rotor.speed < a.rotor.speed * 0.25) return;
    const { radius } = a.rotor;
    add3(a1, rotate3(a1, b.q, a.rotor.hub), b.p);
    if (a1.y - ground.height(a1.x, a1.z, a1.y) < radius * 1.6)
      for (let i = 0; i < 12; i++) {
        const t = (i / 12) * TAU;
        add3(a2, rotate3(a2, b.q, set3(a2, Math.cos(t) * radius * 0.98, 0, Math.sin(t) * radius * 0.98)), a1);
        if (a2.y < ground.height(a2.x, a2.z, a2.y) + 0.05) {
          crash(world, e, c, 'rotor');
          return;
        }
      }
    for (const t of ground.trees(a1.x, a1.z, radius + 4)) {
      const up = (a1.y - t.y) / t.height;
      if (up > 1 || up < 0) continue;
      // Twigs at the edge of a crown give way. Branches and trunks do not.
      const wood = t.crown * (1 - up) * 0.5 + t.trunk;
      if (Math.hypot(t.x - a1.x, t.z - a1.z) < radius + wood * 0.8) {
        crash(world, e, c, 'tree');
        return;
      }
    }
    const hit = physics.discHits(a1, b.q, radius * 0.97, 0.12);
    if (hit) crash(world, e, c, hit === 'tree' ? 'tree' : 'rotor');
  });
};

/**
 * Blades that hit something break off, and a hub that turns five times a second throws the machine under it to one side and
 * round. From here on it only falls.
 */
const shatter = (world: World, e: Entity): void => {
  const c = world.get(e, Craft);
  const b = world.get(e, Body);
  if (!c || !b) return;
  const a = world.define(AIRFRAMES, c.airframe);
  const share = Math.min(1, c.rotor.speed / a.rotor.speed);
  if (share < 0.2) return;
  const way = world.rng('flight').range(0, TAU);
  // Newton seconds, all in one tick.
  const kick = (4200 * share * share) / TICK;
  add3(a1, rotate3(a1, b.q, a.rotor.hub), b.p);
  push(b, set3(a2, Math.cos(way) * kick, 0, Math.sin(way) * kick), a1);
  turn(b, rotate3(a2, b.q, set3(a2, 0, (24000 * share) / TICK, 0)));
};

export default defineSim({
  id: 'flight',
  requires: ['physics', 'ground', 'weather'],
  components: [Craft, Hanging, Guide],
  states: [Pilot],
  milestones: ['flight:landed'],
  systems: [
    { id: 'flight.weigh', phase: 'sense', run: weigh },
    { id: 'flight.engine', phase: 'sense', run: engine },
    { id: 'flight.levers', phase: 'decide', run: levers },
    { id: 'flight.forces', phase: 'push', run: forces },
    { id: 'flight.footing', phase: 'push', run: footing },
    { id: 'flight.drag', phase: 'push', run: drag },
    { id: 'flight.readings', phase: 'react', run: readings },
    { id: 'flight.strikes', phase: 'react', every: 0.05, run: strikes },
  ],
  commands: {
    'flight:stick'(d, world) {
      const p = playerCraft(world);
      if (!p) return;
      p.craft.stick.pitch = clamp(d.pitch, -1, 1);
      p.craft.stick.roll = clamp(d.roll, -1, 1);
      p.craft.stick.yaw = clamp(d.yaw, -1, 1);
      p.craft.stick.climb = clamp(d.climb, -1, 1);
      p.craft.assist = world.state(Pilot).assist;
    },
    'flight:engine'({ on }, world) {
      const p = playerCraft(world);
      if (!p || p.craft.wrecked) return;
      const { craft, entity } = p;
      if (on && craft.fuel > 0 && (craft.engine === 'off' || craft.engine === 'stopping'))
        setEngine(world, entity, craft, 'starting');
      if (!on && craft.read.landed && (craft.engine === 'running' || craft.engine === 'starting'))
        setEngine(world, entity, craft, 'stopping');
    },
    'flight:assist'({ assist }, world) {
      world.state(Pilot).assist = assist;
    },
  },
  on: {
    'flight:crash': ({ craft }, world) => shatter(world, craft),
    'flight:damage'({ craft, amount }, world) {
      const s = scratch(world, craft);
      s.jolt = Math.min(1, s.jolt + 0.3 + amount * 2);
    },
    'physics:hit'({ entity, against, speed }, world) {
      const c = world.get(entity, Craft);
      if (!c) return;
      if (c.wrecked) {
        strike(world, entity, speed);
        return;
      }
      const cause: CrashCause = against === 'tree' ? 'tree' : against === 'building' ? 'building' : 'ground';
      if (speed > 2.6) {
        crash(world, entity, c, cause);
        strike(world, entity, speed);
      } else hurt(world, entity, speed * 0.12, cause);
    },
  },
});
