import { Matrix3, Matrix4, Vector2, Vector3, Vector4 } from 'three';
import { clamp, lerp, smoothstep } from '#kernel/index.ts';
import type { Aim, Heavens } from '#world/heavens.ts';

/** Kilometres from the middle of the earth to the ground and to the end of the air, as in the shader. */
const RG = 6360;
const RT = 6460;
const DEGREE = Math.PI / 180;

/**
 * Light on open, level ground for every height of the sun in degrees: from the sun and from the sky, as measured from
 * this game's own bare sky. The first morning has the sun at 20.6 degrees.
 */
const LIGHT: readonly (readonly [number, number])[] = [
  [-10, 9.89e-7],
  [-8, 9.49e-6],
  [-6, 8.97e-5],
  [-5, 2.55e-4],
  [-4, 7.43e-4],
  [-3, 1.87e-3],
  [-2, 4.15e-3],
  [-1, 7.87e-3],
  [0, 1.32e-2],
  [2, 2.93e-2],
  [5, 6.61e-2],
  [10, 0.144],
  [20.6, 0.323],
  [33, 0.522],
];
const lightUnder = (sine: number): number => {
  const el = Math.asin(clamp(sine, -1, 1)) / DEGREE;
  let i = 1;
  while (i < LIGHT.length - 1 && LIGHT[i]![0] < el) i++;
  const [a, la] = LIGHT[i - 1]!;
  const [b, lb] = LIGHT[i]!;
  return Math.exp(lerp(Math.log(la), Math.log(lb), clamp((el - a) / (b - a), 0, 1)));
};
const MORNING = lightUnder(Math.sin(20.6 * DEGREE));
/** A full moon against the sun. The real thing is three hundred times weaker still, but then you could not fly by it. */
const MOON = 0.0014;
/** It is no bluer than the sun. Eyes that have got used to the dark see it so. */
const MOON_COLOUR = new Vector3(0.66, 0.83, 1.08);
/** How far eyes and cameras go along with the light outside. At 1 noon and midnight would be equally bright. */
const ADAPTS = 0.8;

/** What is left of a light in the sky, `sine` high, when it has come down to a height in kilometres. */
export const through = (out: Vector3, sine: number, height: number, haze: number): Vector3 => {
  const r = RG + height;
  const rim = -Math.sqrt(height * (2 * RG + height)) / r;
  const c = Math.max(sine, rim);
  const s = Math.sqrt(1 - c * c);
  const far = -r * c + Math.sqrt(r * r * c * c + (RT - r) * (RT + r));
  let red = 0;
  let green = 0;
  let blue = 0;
  // Short steps where the air is thick, longer ones higher up.
  const n = 80;
  for (let i = 0, was = 0; i < n; i++) {
    const end = far * ((i + 1) / n) ** 2;
    const t = (was + end) / 2;
    const step = (end - was) * 1e-3;
    was = end;
    const h = Math.max(0, Math.hypot(s * t, r + c * t) - RG);
    const dust = 4.496 * Math.exp(-h / 1.05) * haze;
    const air = Math.exp(-h / 8);
    const ozone = Math.max(0, 1 - Math.abs(h - 25) / 15);
    red += (5.802 * air + dust + 2.6 * ozone) * step;
    green += (13.558 * air + dust + 1.881 * ozone) * step;
    blue += (33.1 * air + dust + 0.085 * ozone) * step;
  }
  // The earth covers the disc of the sun bit by bit.
  const seen = smoothstep(-0.005, 0.005, sine - rim);
  return out.set(1.083 * Math.exp(-red), Math.exp(-green), Math.exp(-blue)).multiplyScalar(seen);
};

const toward = (out: Vector3, { heading, elevation }: Aim): Vector3 => {
  const flat = Math.cos(elevation);
  return out.set(Math.sin(heading) * flat, Math.sin(elevation), -Math.cos(heading) * flat);
};

/**
 * The light there is at one moment, in numbers for the shaders. All of it is multiplied by `gain`, which goes along with
 * the light outside: that way a night is as bright in the numbers as a day is, nearly, and nothing that counts on that
 * has to know what time it is. Lamps are the other way round, see `lamps`.
 */
export class Daylight {
  readonly sun = new Vector3();
  readonly moon = new Vector3();
  /** The one that throws shadows: which way it is, its light above the air, and what arrives in the valley. */
  readonly caster = new Vector3();
  readonly cast = new Vector3();
  readonly arrives = new Vector3();
  /** Moonlight above the air. */
  readonly moonlight = new Vector3();
  /** The way to the sun over the ground, also when it is down. */
  readonly way = new Vector2();
  /** Sine of the sun's height, what its light is multiplied by, sine of the moon's height, and how much of a night it is. */
  readonly day = new Vector4();
  gain = 1;
  /** How bright a lamp looks: 1 at night, next to nothing in the sun. */
  lamps = 0;
  /** Turns a direction in the valley into one among the stars. */
  readonly stars = new Matrix3();
  readonly #pole = new Vector3();
  readonly #round = new Matrix4();

  set(h: Heavens, haze: number): void {
    toward(this.sun, h.sun);
    toward(this.moon, h.moon);
    const moon = MOON * h.moonlight;
    const light = lightUnder(this.sun.y) + moon * lightUnder(this.moon.y);
    this.gain = (light / MORNING) ** -ADAPTS;
    this.moonlight.copy(MOON_COLOUR).multiplyScalar(moon * this.gain);
    const bySun = h.by === 'sun';
    this.caster.copy(bySun ? this.sun : this.moon);
    if (bySun) this.cast.setScalar(this.gain);
    else this.cast.copy(this.moonlight);
    through(this.arrives, this.caster.y, 0.1, haze).multiply(this.cast);
    this.way.set(this.sun.x, this.sun.z).normalize();
    this.day.set(this.sun.y, this.gain, this.moon.y, h.night);
    this.lamps = this.gain * MOON ** ADAPTS;
    toward(this.#pole, h.pole);
    this.stars.setFromMatrix4(this.#round.makeRotationAxis(this.#pole, h.turn));
  }
}
