import { clamp01, smoothstep, TAU, vec3, type Entity, type World } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import { AIRFRAMES, Craft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { puffsFor } from '#view/puffs.ts';
import { Fog, fogDepth, fogTop, holesIn } from './api.ts';

/** Lays the fog into the valley, and lets rotors tear at it. The stage draws it, see `Veil` in src/view/veil.ts. */
export default defineView({
  id: 'fog',
  create(ctx) {
    const { stage } = ctx;
    const puffs = puffsFor(stage);
    const owed = new Map<Entity, number>();
    const gone = { x: 0, z: 0 };
    const at = vec3();
    const wind = vec3();
    // It matters whether the camera itself is in it, and that is where it belongs only by now.
    stage.before.add((dt) => {
      const { world } = ctx.sim;
      const s = world.state(Fog);
      // The simulation looks four times a second. While hours go by like seconds, that would show.
      const deep = s.held ?? fogDepth(hoursAt(world), world.seed);
      const { x, y, z } = stage.camera.position;
      const top = fogTop(world, x, z);
      if (deep <= 0 || top === undefined) {
        stage.veil.fog(undefined);
        return;
      }
      windAt(wind, world, Object.assign(at, { x, y: top, z }));
      gone.x -= wind.x * dt;
      gone.z -= wind.z * dt;
      const thick = clamp01(deep / 10);
      const land = world.use(Ground).top(x, z);
      stage.veil.fog({
        deep,
        thick,
        gone,
        holes: holesIn(s),
        over: top - y,
        below:
          0.8 *
          thick *
          smoothstep(4, 25, top - land) *
          smoothstep(top - 4, top + 6, y) *
          Math.exp((top - y) / 320),
      });
    });

    /** Shreds of it fly outward where the blast from a rotor meets the top, and thin away in the dry air above. */
    const tear = (world: World, dt: number): void => {
      if (world.state(Fog).deep <= 6) return;
      for (const [e, craft] of world.query(Craft)) {
        const { p, v } = world.need(e, Body);
        const top = fogTop(world, p.x, p.z);
        if (top === undefined || top < world.use(Ground).top(p.x, p.z) + 3) continue;
        const over = p.y - top;
        const works = craft.read.blow * smoothstep(34, 5, over) * smoothstep(-12, -1, over);
        const count = (owed.get(e) ?? 0) + dt * 26 * works * (puffs.max / 900);
        owed.set(e, count % 1);
        const { radius } = world.define(AIRFRAMES, craft.airframe).rotor;
        windAt(wind, world, p);
        for (let i = 1; i <= count; i++) {
          const a = puffs.chance() * TAU;
          const [east, south] = [Math.sin(a), Math.cos(a)];
          const r = radius * (0.5 + 1.3 * puffs.chance());
          const out = (3 + 6 * puffs.chance()) * works;
          const pale = 0.8 + 0.12 * puffs.chance();
          puffs.add({
            ...{ x: p.x + east * r, y: top - 1.5 + 2.5 * puffs.chance(), z: p.z + south * r },
            ...{ vx: east * out + v.x * 0.25, vy: 0.4 + 1.1 * puffs.chance(), vz: south * out + v.z * 0.25 },
            ...{ wx: wind.x, wy: 0, wz: wind.z, drag: 0.55, rise: 0.3 },
            ...{
              size: 2 + 2.5 * puffs.chance(),
              grow: 8 + 7 * puffs.chance(),
              life: 2.4 + 2.6 * puffs.chance(),
            },
            ...{ r: pale, g: pale, b: pale * 1.02, thick: 0.34 * (0.5 + 0.5 * puffs.chance()) * works },
          });
        }
      }
    };
    return {
      frame: ({ dt, world }) => tear(world, dt),
      reset: () => owed.clear(),
    };
  },
});
