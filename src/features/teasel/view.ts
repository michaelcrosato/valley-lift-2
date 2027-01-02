import { Mesh, Vector3 } from 'three';
import { clamp, vec3 } from '#kernel/index.ts';
import { fromSite, siteQuat, siteSpot } from '#world/site.ts';
import { hourOf, isDark, lightsOn } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { passing } from '#features/people/api.ts';
import { PLACES, WINDOWS } from '#features/places/api.ts';
import { windAt } from '#features/weather/api.ts';
import { Doors } from '#view/doors.ts';
import { defineView } from '#view/feature.ts';
import type { Shape } from '#view/mould.ts';
import { Plume, puffsFor, smoke, type Puff } from '#view/puffs.ts';
import { geometryOf, solidsFor } from '#view/solid.ts';
import { Teasel, TEASEL } from './api.ts';
import { frames, spots, strips } from './layout.ts';
import { flash, signals } from './mirror.ts';
import { frameShape, laid, stretched } from './view/cloth.ts';

const WINDOW = 'window-nela';
/** The sun in a shaving mirror. From so near it does not have to shine as far, metres. */
const SUN = new Vector3(60, 55, 44);
const NEAR = 900;
/** Far away the hill is drawn a little coarser, and would grow over the cloth that lies on it: metres up for each metre off. */
const RISES = 0.0005;
const MOST = 0.6;

export default defineView({
  id: 'teasel',
  order: 50,
  async create(ctx) {
    const { stage, assets } = ctx;
    const { world } = ctx.sim;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/teasel.glb')]);
    const place = world.define(PLACES, TEASEL);
    const ground = world.use(Ground);
    const base = ground.height(place.x, place.z);
    const awake = { value: 0 };
    const reach = { near: true, mid: true };
    const parts = file.scene.children.map((c) => c.name).filter((name) => name !== WINDOW);
    const built = solids.build(file, { reach: { ...reach, far: true }, awake, only: parts });
    const { root, part } = built;
    root.position.copy(siteSpot(place, base));
    root.quaternion.copy(siteQuat(place));
    stage.scene.add(root);
    const lit = { value: 0 };
    root.add(solids.build(file, { reach: { near: true }, awake: lit, only: [WINDOW] }).root);
    const doors = new Doors(stage, place, spots, built);

    // What stands and lies on the slope was made for exactly this slope.
    const hill = (x: number, z: number): number => {
      const p = fromSite(place, x, z);
      return ground.height(p.x, p.z) - base;
    };
    const [solid, shadow] = [solids.material(), solids.shadow()];
    const put = (shape: Shape, casts: boolean): Mesh => {
      const mesh = new Mesh(geometryOf(shape), solid);
      root.add(mesh);
      if (casts) stage.cast(new Mesh(mesh.geometry, shadow), mesh, reach);
      return mesh;
    };
    put(frameShape(frames, hill), true);
    const hung = put(stretched(frames, hill), true);
    const lies = put(laid(strips, hill), false);

    // A wire among the washing.
    const aerial = part('aerial');
    root.updateMatrixWorld();
    const mirror = part('mirror');
    const window = root.localToWorld(mirror.position.clone());
    const shines = stage.lamps.hang(mirror, [0, 0, 0], {
      ...{ colour: SUN, level: 0, reach: 0, glow: 0.9 },
      ...{ byDay: 1, flashes: true },
    });

    const puffs = puffsFor(stage);
    const air = vec3();
    const plume = (name: string, rate: number, o: Parameters<typeof smoke>[3], far: number) => {
      const at = root.localToWorld(part(name).position.clone());
      const make = (chance: () => number): Puff => smoke(chance, at, windAt(air, ctx.sim.world, at), o);
      return { at, plume: new Plume(puffs, { rate, life: o.life, reach: far, make }) };
    };
    const kitchen = { warm: 1.3, size: 6, life: 11, thick: 0.15, colour: [0.5, 0.51, 0.54] } as const;
    const steam = { warm: 0.8, size: 3.4, life: 5, thick: 0.26, colour: [0.8, 0.82, 0.85] } as const;
    const plumes = [
      ...[0, 1, 2, 3].map((i) => plume(`smoke-${i}`, 3, kitchen, 1500)),
      // The fire under the copper burns all day, and that is what one sees over the trees from across the river.
      plume('smoke-dye', 9, { ...kitchen, warm: 1.6, size: 7.5, thick: 0.2 }, 2600),
      plume('steam-0', 6, steam, 500),
      plume('steam-1', 6, steam, 500),
    ];

    return {
      frame({ dt, world }) {
        const eye = stage.camera.position;
        for (const p of plumes) p.plume.frame(dt, eye.distanceTo(p.at));
        const { out, seen, hears } = world.state(Teasel);
        hung.visible = lies.visible = out;
        aerial.visible = hears !== null;
        const away = eye.distanceTo(window);
        lies.position.y = Math.min(MOST, away * RISES);
        shines.level = signals(world) ? flash(world.time, seen.sign) * clamp(away / NEAR, 0.25, 1) : 0;
        // Behind their curtains they have no more light than they need.
        awake.value = lightsOn(hourOf(world)) * 0.7;
        lit.value = world.content(WINDOWS).get(WINDOW)?.(world) ?? awake.value;
        doors.frame(dt, isDark(world), (spot) => passing(world, place, place.spots![spot]!));
      },
    };
  },
});
