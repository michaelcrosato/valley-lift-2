import type { Vector3 } from 'three';
import { damp, dampAngle, smoothstep, TAU, vec3 } from '#kernel/index.ts';
import { siteQuat, siteSpot } from '#world/site.ts';
import { Ground } from '#features/ground/api.ts';
import { CLOTHS, PLACES } from '#features/places/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { flame, Plume, puffsFor, smoke, type Puff } from '#view/puffs.ts';
import { Cloth } from '#view/recolour.ts';
import { solidsFor } from '#view/solid.ts';
import { fire } from './fire.ts';

export default defineView({
  id: 'larkspur',
  order: 50,
  async create(ctx) {
    const { stage, assets } = ctx;
    const { world } = ctx.sim;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/larkspur.glb')]);
    const place = world.content(PLACES).get('larkspur')!;
    const base = world.use(Ground).height(place.x, place.z);
    const { root, part, lamps } = solids.build(file, { reach: { near: true, mid: true } });
    root.position.copy(siteSpot(place, base));
    root.quaternion.copy(siteQuat(place));
    stage.scene.add(root);

    // The windsock tells the truth: it reads the same wind the helicopter flies in.
    const sock = part('sock');
    sock.rotation.order = 'YXZ';
    const at = siteSpot(place, base + sock.position.y, sock.position.x, sock.position.z);
    const wind = vec3();
    const sewn = new Cloth(sock);
    let toward = 0;
    let droop = 1;

    // The camp fire and the generator.
    let hearthside = fire(world);
    let look = 0;
    const puffs = puffsFor(stage);
    const air = vec3();
    const plume = (
      name: string,
      rate: number,
      o: Parameters<typeof smoke>[3],
      reach: number,
    ): { at: Vector3; plume: Plume } => {
      const spot = root.localToWorld(part(name).position.clone());
      const make = (chance: () => number): Puff => smoke(chance, spot, windAt(air, ctx.sim.world, spot), o);
      return { at: spot, plume: new Plume(puffs, { rate, life: o.life, reach, make }) };
    };
    root.updateMatrixWorld();
    const burning = plume(
      'smoke-fire',
      5,
      { warm: 1.5, size: 4.5, life: 8, thick: 0.16, colour: [0.42, 0.43, 0.46] },
      700,
    );
    // White and heavy, while the rain has something left to put out.
    const steam = plume(
      'smoke-fire',
      9,
      { warm: 0.8, size: 3.4, life: 5, thick: 0.26, colour: [0.8, 0.82, 0.85] },
      500,
    );
    const exhaust = plume(
      'smoke-generator',
      6,
      { warm: 1.1, size: 1.6, life: 2.4, thick: 0.12, colour: [0.2, 0.2, 0.22] },
      160,
    );

    // Small flames under the kettle.
    const hearth = root.localToWorld(part('lamp-fire').position.clone());
    const under = vec3();
    const glow = lamps.get('lamp-fire')!;
    const flames = new Plume(puffs, {
      ...{ rate: 13, life: 1, reach: 420 },
      make(chance) {
        const a = chance() * TAU;
        const r = 0.24 * Math.sqrt(chance());
        under.x = hearth.x + Math.cos(a) * r;
        under.y = hearth.y - 0.03;
        under.z = hearth.z + Math.sin(a) * r;
        const tall = (0.16 + 0.2 * chance()) * (1.2 - r) * (0.45 + 0.55 * hearthside.burns);
        return flame(chance, under, windAt(air, ctx.sim.world, hearth), tall);
      },
    });

    return {
      frame({ dt, time, world }) {
        windAt(wind, world, at);
        const speed = Math.hypot(wind.x, wind.z);
        toward = dampAngle(toward, Math.atan2(wind.x, -wind.z), 1.6, dt);
        droop = damp(droop, 1.35 * (1 - smoothstep(0.4, 6.5, speed)), 1.8, dt);
        const sway = 0.05 + 0.05 * droop;
        sock.rotation.y = place.heading - toward + sway * Math.sin(time * 1.9) + 0.03 * Math.sin(time * 4.7);
        sock.rotation.x = -droop + 0.04 * Math.sin(time * 3.1);
        sewn.dye(world.content(CLOTHS).get('larkspur-sock')?.(world));

        if ((look -= dt) < 0) {
          look = 0.5;
          hearthside = fire(world);
        }
        const { burns, rain } = hearthside;
        const eye = stage.camera.position;
        exhaust.plume.frame(dt, eye.distanceTo(exhaust.at));
        burning.plume.frame(dt, eye.distanceTo(burning.at), burns > 0.05);
        steam.plume.frame(dt, eye.distanceTo(steam.at), rain * burns > 0.02);
        flames.frame(dt, eye.distanceTo(hearth), burns > 0.05);
        // Embers for a while yet.
        glow.level = 0.06 + 0.94 * burns;
      },
    };
  },
});
