import { smoothstep, vec3 } from '#kernel/index.ts';
import { AIRFRAMES, Craft, type CraftData } from '#features/flight/api.ts';
import { Ground, type GroundService } from '#features/ground/api.ts';
import { Body, type BodyData } from '#features/physics/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView, type Frame } from '#view/feature.ts';
import { puffsFor } from '#view/puffs.ts';

type Kind = ReturnType<GroundService['kind']>;

/** What a rotor stirs up from each kind of ground: how readily, its colour, how thick, and loose bits that fly. */
interface Stirred {
  readonly much: number;
  readonly colour: readonly [number, number, number];
  readonly thick: number;
  readonly bits?: { readonly much: number; readonly colours: readonly (readonly [number, number, number])[] };
}
const STIRRED: Record<Kind, Stirred> = {
  dirt: { much: 1, colour: [0.36, 0.255, 0.165], thick: 0.23 },
  gravel: { much: 0.55, colour: [0.36, 0.34, 0.31], thick: 0.2 },
  grass: {
    much: 0.16,
    colour: [0.33, 0.29, 0.17],
    thick: 0.13,
    bits: {
      much: 0.5,
      colours: [
        [0.3, 0.27, 0.07],
        [0.17, 0.2, 0.05],
        [0.42, 0.36, 0.17],
      ],
    },
  },
  forest: {
    much: 0.3,
    colour: [0.26, 0.19, 0.12],
    thick: 0.16,
    bits: {
      much: 1,
      colours: [
        [0.5, 0.24, 0.03],
        [0.35, 0.12, 0.03],
        [0.45, 0.36, 0.06],
      ],
    },
  },
  rock: { much: 0.12, colour: [0.35, 0.33, 0.31], thick: 0.14 },
  snow: { much: 1, colour: [0.86, 0.89, 0.93], thick: 0.42 },
  water: {
    much: 1,
    colour: [0.78, 0.83, 0.85],
    thick: 0.17,
    bits: { much: 0.7, colours: [[0.85, 0.9, 0.92]] },
  },
};

const wind = vec3();
const at = vec3();

/** Dust, spray and smoke that helicopters make, whichever helicopter it is. */
export default defineView({
  id: 'smoke',
  order: 80,
  create({ stage }) {
    const puffs = puffsFor(stage);
    const chance = (): number => puffs.chance();
    const share = puffs.max / 900;
    const owed = new Map<number, { dust: number; fire: number }>();

    const stir = (f: Frame, c: Readonly<CraftData>, b: Readonly<BodyData>, count: number): void => {
      const ground = f.world.use(Ground);
      const wash = c.read.wash;
      const { radius } = f.world.define(AIRFRAMES, c.airframe).rotor;
      windAt(wind, f.world, b.p);
      for (let i = 0; i < count; i++) {
        const a = chance() * 6.283;
        const r = radius * (0.25 + 0.95 * Math.sqrt(chance()));
        const c = Math.cos(a);
        const s = Math.sin(a);
        const x = b.p.x + c * r;
        const z = b.p.z + s * r;
        const look = STIRRED[ground.kind(x, z)];
        const y = ground.top(x, z);
        const out = (3.5 + 6 * chance()) * wash;
        // The air under a rotor turns with it, a little.
        const round = (chance() - 0.2) * 2 * wash;
        const air = { wx: wind.x * 0.7, wy: 0, wz: wind.z * 0.7 };
        if (look.bits && chance() < look.bits.much * 0.55) {
          const [red, green, blue] = look.bits.colours[Math.floor(chance() * look.bits.colours.length)]!;
          puffs.add({
            ...{
              x,
              y: y + 0.1,
              z,
              vx: c * out - s * round,
              vy: 1 + chance() * 2.4 * wash,
              vz: s * out + c * round,
            },
            ...{ ...air, drag: 1.3, size: 0.05 + chance() * 0.07, grow: 0.06, life: 1.2 + chance() * 1.6 },
            ...{ r: red, g: green, b: blue, thick: 0.95, speck: 1, rise: -2.2 },
          });
        }
        if (chance() > look.much) continue;
        const [red, green, blue] = look.colour;
        const shade = 0.88 + chance() * 0.24;
        puffs.add({
          ...{
            x,
            y: y + 0.25,
            z,
            vx: c * out - s * round,
            vy: 0.2 + chance() * 0.5,
            vz: s * out + c * round,
          },
          ...{
            ...air,
            drag: 0.85,
            size: 1.1 + chance() * 1.2,
            grow: 5 + chance() * 4.5,
            life: 1.9 + chance() * 2.6,
          },
          ...{ r: red * shade, g: green * shade, b: blue * shade },
          thick: look.thick * (0.45 + 0.55 * chance()) * smoothstep(0.02, 0.5, wash),
          // Out past the blades the air rolls up into a ring.
          rise: 0.5 + chance() * 1.7,
        });
      }
    };

    const burn = (f: Frame, b: Readonly<BodyData>, age: number, count: number): void => {
      windAt(wind, f.world, b.p);
      const fade = smoothstep(90, 30, age);
      for (let i = 0; i < count; i++) {
        const flame = chance() < 0.4 * fade;
        const spread = flame ? 1 : 1.6;
        at.x = b.p.x + (chance() - 0.5) * spread * 1.8;
        at.y = b.p.y - 0.4 + chance() * 0.8;
        at.z = b.p.z + (chance() - 0.5) * spread * 1.8;
        const dark = 0.02 + chance() * 0.03;
        puffs.add({
          ...{
            ...at,
            vx: chance() - 0.5,
            vy: flame ? 2.4 : 3.4,
            vz: chance() - 0.5,
            wx: wind.x,
            wy: 2.2,
            wz: wind.z,
          },
          ...(flame
            ? {
                drag: 0.6,
                size: 1.1,
                grow: 1.9,
                life: 0.55 + chance() * 0.5,
                r: 0.1,
                g: 0.05,
                b: 0.03,
                thick: 0.5,
                glow: 5,
              }
            : {
                drag: 0.5,
                size: 1.5,
                grow: 11,
                life: 5 + chance() * 4,
                r: dark,
                g: dark,
                b: dark * 1.1,
                thick: 0.55 * fade + 0.1,
              }),
          rise: 1.4,
        });
      }
    };

    return {
      frame(f) {
        if (f.dt === 0) return;
        const eye = stage.camera.position;
        for (const [e, c, b] of f.world.query(Craft, Body)) {
          if (Math.hypot(eye.x - b.p.x, eye.y - b.p.y, eye.z - b.p.z) > 900) continue;
          let o = owed.get(e);
          if (!o) owed.set(e, (o = { dust: 0, fire: 0 }));
          const wash = c.read.wash;
          if (wash > 0.04 && !c.wrecked) {
            o.dust += f.dt * 120 * share * wash ** 1.3;
            const n = Math.floor(o.dust);
            o.dust -= n;
            stir(f, c, b, n);
          }
          if (c.wrecked) {
            o.fire += f.dt * 26 * Math.min(1, share * 1.4);
            const n = Math.floor(o.fire);
            o.fire -= n;
            burn(f, b, c.since, n);
          }
        }
      },
      reset() {
        puffs.clear();
        owed.clear();
      },
    };
  },
});
