import { vec3 } from '#kernel/index.ts';
import type { Airframe } from '#features/flight/api.ts';

/**
 * The Heron: a 1971 utility helicopter. Slow, loud, honest. Eight seats or two crates.
 *
 * It weighs and lifts what a real light utility helicopter of its day did. docs/flight-model.md has the sums.
 */
export const HERON: Airframe = {
  shape: 'heron',
  emptyMass: 2350,
  crewMass: 90,
  fuelMax: 620,
  grossMax: 4200,
  centre: vec3(0, -0.05, 0),
  inertia: vec3(14000, 12000, 3500),
  rotor: {
    hub: vec3(0, 1.75, -0.1),
    radius: 6.9,
    blades: 4,
    solidity: 0.0775,
    liftSlope: 5.7,
    bladeDrag: 0.0105,
    speed: 31.4,
    inertia: 3800,
    lag: 0.073,
    stiffness: 90000,
    mastTilt: 0.05,
    tiltMax: 0.21,
    pitchMin: -0.03,
    pitchMax: 0.27,
  },
  tail: { at: vec3(-0.35, 0.95, 8.2), thrustMax: 5200, damping: 250, gearing: 5.2 },
  engine: { power: 820000, startSeconds: 11, idleBurn: 0.03, burn: 3 * 1e-7 },
  drag: vec3(9, 7, 2.9),
  fin: { at: vec3(0, 0.7, 7.8), area: 1.15 },
  stabiliser: { at: vec3(0, 0.15, 6.1), area: 1.35, angle: -0.035 },
  skids: {
    points: [
      vec3(-1.15, -1.75, -1.7),
      vec3(1.15, -1.75, -1.7),
      vec3(-1.15, -1.75, 0),
      vec3(1.15, -1.75, 0),
      vec3(-1.15, -1.75, 1.6),
      vec3(1.15, -1.75, 1.6),
    ],
    spring: 100000,
    damper: 7600,
    grip: 0.6,
  },
  handling: { pitchMax: 0.4, rollMax: 0.66, yawRate: 1.05, climb: 7.5, descend: 6.5 },
  cabin: {
    floor: -0.94,
    door: { x: 2, z: -0.45 },
    step: { x: 1.78, z: -1.3 },
    slots: [
      vec3(-0.47, -0.93, 0.18),
      vec3(0.47, -0.93, 0.18),
      vec3(-0.47, -0.93, -0.92),
      vec3(0.47, -0.93, -0.92),
    ],
    // The left-hand seat up front, with the best view in the valley.
    seats: [vec3(-0.5, -0.5, -2.12)],
    watch: { seat: vec3(-0.36, -0.5, -1.47), sill: vec3(-0.9, -0.93, -1.34) },
    pilot: vec3(0.5, 0.3, -2.1),
  },
  keepOff: [
    { z: -1, wide: 2.4, long: 5.2 },
    { z: 7, wide: 2.8, long: 11 },
  ],
  lamp: vec3(0, -1.16, -3.02),
  hook: vec3(0, -1.39, -0.1),
  // The engine bay behind the left-hand door, the shaft along the tail, and the nose. All on one side, so nobody has to
  // duck under the tail.
  panels: [
    { at: vec3(-0.88, -0.22, 1.9), from: { x: -1.4, z: 1.9 } },
    { at: vec3(-0.33, 0.25, 4.4), from: { x: -0.85, z: 4.4 } },
    { at: vec3(-0.25, -0.5, -4.0), from: { x: -0.25, z: -4.52 } },
  ],
};
