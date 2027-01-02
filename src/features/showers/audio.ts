import { smoothstep, TAU, vec3 } from '#kernel/index.ts';
import { Cloth, flapping } from '#audio/cloth.ts';
import { drip, rainAllRound, rainCloseBy, rainOnCanvas, rainOnSteel } from '#audio/rain.ts';
import { defineAudio } from '#audio/feature.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { windAt } from '#features/weather/api.ts';
import { rainAt, shelters, wetAt, type Shelter } from './api.ts';

/** How far off one listens for a shower that is on its way, in metres, and to how many sides. */
const AWAY = 190;
const SIDES = 8;

/**
 * Rain around you, on the helicopter and on the canvas over people's heads, and the rush of a shower that comes over the
 * woods. And that canvas in the wind, or in yours.
 */
export default defineAudio({
  id: 'showers',
  sounds: {
    round: () => [rainAllRound(931), rainAllRound(933)] as const,
    close: () => [rainCloseBy(935), rainCloseBy(943)] as const,
    steel: () => rainOnSteel(951),
    canvas: () => rainOnCanvas(961),
    flaps: () => flapping(986),
    'drip-1': () => drip(981, 1240),
    'drip-2': () => drip(982, 1610),
    'drip-3': () => drip(983, 930),
  },
  create({ mix, sound, sim, stage }) {
    const round = mix.loop(sound('round'), mix.bus.world);
    const close = mix.loop(sound('close'), mix.bus.world);
    const off = mix.spot(70, 700);
    const comes = mix.loop(sound('round'), off.in);
    const hull = mix.spot(11, 150);
    const steel = mix.loop(sound('steel'), hull.in);
    const roofs = shelters(sim.world);
    const over = mix.spot(5, 90);
    const canvas = mix.loop(sound('canvas'), over.in);
    const cloth = new Cloth(mix, sound('flaps'));
    const wind = vec3();
    const wash = vec3();
    /** Seconds until one looks again which roof is nearest, and until the next drop falls from it. */
    let look = 0;
    let next = 0;
    let nearest: Shelter | undefined;
    /** How much water still runs off it when the rain is over, 0 to 1. */
    let runs = 0;

    const drips = (dt: number): void => {
      next -= dt;
      if (!nearest || next > 0 || runs <= 0) return;
      next = (0.12 + 0.5 * Math.random()) / runs;
      const { x, z, heading, wide, long, y } = nearest;
      const along = (Math.random() - 0.5) * wide;
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      mix.shot(sound(`drip-${(1 + Math.floor(Math.random() * 3)) as 1 | 2 | 3}`), {
        at: { x: x + cos * along + (sin * long) / 2, y: y - 2, z: z + sin * along - (cos * long) / 2 },
        near: 6,
        reach: 60,
        gain: 0.35 + 0.65 * Math.random(),
        speed: 0.85 + 0.35 * Math.random(),
      });
    };

    return {
      frame({ world, dt }) {
        if (dt === 0) return;
        const { ear } = mix;
        const here = rainAt(world, ear.x, ear.z);
        const up = Math.max(0, ear.y - world.use(Ground).height(ear.x, ear.z));
        // From high up one hears no drop fall.
        const low = 1 - smoothstep(12, 95, up);
        round.set(0.95 * here ** 0.8 * (0.25 + 0.75 * low), 0.9 + 0.14 * here, 0.4);
        close.set(0.8 * Math.sqrt(here) * low, 0.95 + 0.1 * here, 0.4);

        let sum = 0;
        let x = 0;
        let z = 0;
        for (let i = 0; i < SIDES; i++) {
          const a = (i / SIDES) * TAU;
          const r = rainAt(world, ear.x + Math.sin(a) * AWAY, ear.z - Math.cos(a) * AWAY);
          sum += r / SIDES;
          x += (Math.sin(a) * r) / SIDES;
          z -= (Math.cos(a) * r) / SIDES;
        }
        off.place(ear.x + x * AWAY, ear.y, ear.z + z * AWAY);
        comes.set(0.75 * Math.sqrt(sum) * (1 - 0.7 * here) * (0.35 + 0.65 * low), 0.72, 0.6);

        if ((look -= dt) < 0) {
          look = 0.25;
          const far = (r: Shelter): number => Math.hypot(r.x - ear.x, r.z - ear.z);
          nearest = roofs.reduce<Shelter | undefined>((a, b) => (a && far(a) <= far(b) ? a : b), undefined);
          const hard = nearest ? rainAt(world, nearest.x, nearest.z) : 0;
          if (nearest) {
            over.place(nearest.x, nearest.y, nearest.z);
            cloth.at.place(nearest.x, nearest.y, nearest.z);
          }
          canvas.set(0.8 * hard ** 0.8, 0.98 + 0.12 * hard, 0.4);
          // It goes on for a while when the shower is over.
          runs =
            nearest && far(nearest) < 60
              ? Math.max(0, wetAt(world, nearest.x, nearest.z) - 0.25 - 1.6 * hard)
              : 0;
        }
        drips(dt);
        if (nearest) {
          const { at } = cloth.at;
          stage.wash(wash, at.x, at.y, at.z);
          cloth.blow(windAt(wind, world, at), wash);
        }

        const mine = playerCraft(world);
        const body = mine && world.get(mine.entity, Body);
        if (!body) {
          steel.set(0);
          return;
        }
        hull.place(body.p.x, body.p.y, body.p.z);
        // Falling drops alone, or those and everything it runs into.
        const speed = Math.hypot(body.v.x, body.v.y, body.v.z);
        steel.set(
          rainAt(world, body.p.x, body.p.z) ** 0.8 * (0.5 + speed / 26),
          0.94 + Math.min(0.5, speed / 130),
          0.3,
        );
      },
    };
  },
});
