import { clamp, lerp, set3, smoothstep, vec3, type Vec3 } from '#kernel/index.ts';
import type { Airframe, CraftData } from '../api.ts';

type Spec = Airframe['rotor'];
type Rotor = CraftData['rotor'];

/** What the disc feels, in the craft's own axes. */
export interface Air {
  /** Speed of the hub through the air, and what the wind has to do with it. */
  readonly u: Vec3;
  readonly wind: Vec3;
  /** Spin of the body: nose down and right wing down, rad/s. */
  noseDown: number;
  rollRight: number;
  density: number;
  /** Hub above the ground, m. */
  height: number;
}

export interface Push {
  readonly force: Vec3;
  /** Turning effect of the hub itself, not counting the force's own leverage. */
  readonly torque: Vec3;
  /** Speed along the disc over the speed of the blade tips. */
  advance: number;
  /** Air going down through the disc because the craft climbs or flies with the disc tilted, m/s. */
  through: number;
  /** The share of that which is the wind's doing. */
  gust: number;
  /** 0 to 1, deep in its own downwash. */
  vortex: number;
  /** How much the ground props it up: 1 far away, less near it. */
  cushion: number;
  /** Downwash speed in hover at this thrust, m/s. */
  hover: number;
}

export const newPush = (): Push => ({
  force: vec3(),
  torque: vec3(),
  advance: 0,
  through: 0,
  gust: 0,
  vortex: 0,
  cushion: 1,
  hover: 0,
});

/** Extra power that real downwash costs over the ideal. */
const WASTE = 1.15;

export const discArea = (s: Spec): number => Math.PI * s.radius * s.radius;

/** Speed of the air a rotor has to push down to hold itself up in the open, standing still, m/s. */
export const downwash = (s: Spec, density: number, thrust: number): number =>
  Math.sqrt(Math.max(0, thrust) / (2 * density * discArea(s)));

/** Blade pitch that gives a thrust if this much air goes through the disc, m/s. The assist flies the lever with it. */
export const pitchFor = (
  s: Spec,
  r: Rotor,
  p: Push,
  density: number,
  thrust: number,
  flow: number,
): number => {
  const tip = Math.max(r.speed, s.speed * 0.5) * s.radius;
  const q = density * discArea(s) * tip * tip * s.solidity * s.liftSlope * 0.5;
  return (thrust / q + flow / tip / 2) / (1 / 3 + (p.advance * p.advance) / 2);
};

/** Most thrust that a given shaft power can hold in the air as it is now. */
export const thrustFor = (s: Spec, r: Rotor, p: Push, density: number, watts: number): number => {
  const tip = Math.max(r.speed, s.speed * 0.5) * s.radius;
  const blades =
    (density * discArea(s) * tip ** 3 * s.solidity * s.bladeDrag * (1 + 4.65 * p.advance ** 2)) / 8;
  return Math.max(0, (watts - blades) / Math.max(1.5, WASTE * r.inflow * p.cushion + p.through));
};

/**
 * One step of a rotor: momentum theory for the air it moves, blade element theory for the push it gets, and a disc
 * that flaps. After Leishman, "Principles of Helicopter Aerodynamics".
 */
export const stepRotor = (
  s: Spec,
  r: Rotor,
  lever: CraftData['lever'],
  air: Air,
  dt: number,
  out: Push,
): void => {
  const speed = Math.max(r.speed, 0.5);
  const tip = speed * s.radius;
  const area = discArea(s);

  // The disc's own up, from the mast's lean and the blades' flapping.
  const lean = s.mastTilt + r.forward;
  const nx = Math.sin(r.right);
  const nz = -Math.sin(lean);
  const ny = Math.sqrt(Math.max(0.01, 1 - nx * nx - nz * nz));
  const { u } = air;
  const through = u.x * nx + u.y * ny + u.z * nz;
  out.gust = -(air.wind.x * nx + air.wind.y * ny + air.wind.z * nz);
  const ax = u.x - nx * through;
  const ay = u.y - ny * through;
  const az = u.z - nz * through;
  const along = Math.hypot(ax, ay, az);
  const mu = Math.min(along / tip, 0.5);
  out.advance = mu;
  out.through = through;

  // The ground slows the air under the disc, which costs less power. Cheeseman and Bennett.
  const near = s.radius / (4 * Math.max(air.height, s.radius * 0.45));
  out.cushion = 1 - (near * near) / (1 + (along / Math.max(Math.abs(r.inflow), 1)) ** 2);

  // Push from the blades.
  const flow = (r.inflow * out.cushion + through) / tip;
  const q = air.density * area * tip * tip;
  let load = (s.liftSlope / 2) * (lever.collective * (1 / 3 + (mu * mu) / 2) - flow / 2);
  // Blades stall when asked for too much.
  if (load > 0.115) load = 0.115 + 0.045 * Math.tanh((load - 0.115) / 0.045);
  else if (load < -0.06) load = -0.06;
  const thrust = q * s.solidity * load;
  r.thrust = thrust;

  // Air drawn through the disc settles toward what the push needs, with a lag: air has weight too.
  const h2 = Math.abs(thrust) / (2 * air.density * area);
  const hover = Math.sqrt(h2);
  out.hover = hover;
  const total = Math.hypot(along, through + r.inflow);
  let want = (Math.sign(thrust) * h2) / Math.max(total, 0.6);
  const sink = hover > 1 ? through / hover : 0;
  let vortex = 0;
  if (thrust > 0 && sink < 0) {
    const still = 1 - smoothstep(0.35, 1.05, along / hover);
    if (sink > -2) {
      // Sinking into its own downwash: the air goes round and round instead of down. Measured curve.
      const ring = hover * (1 - 1.125 * sink - 1.372 * sink ** 2 - 1.718 * sink ** 3 - 0.655 * sink ** 4);
      want = lerp(want, ring, still);
      vortex = still * smoothstep(-0.42, -0.75, sink) * smoothstep(-1.65, -1.2, sink);
    } else want = lerp(want, hover * (-sink / 2 - Math.sqrt(Math.max(0, (sink * sink) / 4 - 1))), still);
  }
  out.vortex = vortex;
  const slow = clamp((0.35 * s.radius) / (2 * Math.max(total, 2)), 0.04, 0.3);
  r.inflow += (want - r.inflow) * (1 - Math.exp(-dt / slow));

  // Power it takes: moving air, climbing, and dragging the blades round.
  const ct = s.solidity * load;
  const stall = Math.max(0, load - 0.1) * 0.35;
  const cq =
    ct * ((WASTE * r.inflow * out.cushion + through) / tip) +
    (s.solidity * (s.bladeDrag + stall) * (1 + 4.65 * mu * mu)) / 8;
  r.torque = q * s.radius * cq;

  // Which way it is going, seen from above the disc.
  const goForward = along > 0.1 ? -az / along : 0;
  const goRight = along > 0.1 ? ax / along : 0;

  // The disc leans back from the wind it flies into, and trails behind when the body turns under it.
  const back = clamp((2 * mu * ((4 / 3) * lever.collective - flow)) / (1 + 1.5 * mu * mu), 0, 0.16);
  // Air reaches the back of the disc already moving, so the disc rolls a little as it leaves the hover.
  const roll = 0.02 * smoothstep(0.012, 0.04, mu) * smoothstep(0.13, 0.05, mu);
  const wantForward = lever.forward - s.lag * air.noseDown - back * goForward - roll * goRight;
  const wantRight = lever.right - s.lag * air.rollRight - back * goRight + roll * goForward;
  const follow = 1 - Math.exp((-dt * Math.max(r.speed, 1)) / (s.lag * s.speed));
  r.forward = clamp(r.forward + (wantForward - r.forward) * follow, -0.3, 0.3);
  r.right = clamp(r.right + (wantRight - r.right) * follow, -0.3, 0.3);

  const drag = (q * s.solidity * s.bladeDrag * mu) / 4 / Math.max(along, 0.1);
  set3(out.force, nx * thrust - ax * drag, ny * thrust - ay * drag, nz * thrust - az * drag);
  const grip = s.stiffness * (r.speed / s.speed) ** 2;
  set3(out.torque, -grip * r.forward, 0, -grip * r.right);
};
