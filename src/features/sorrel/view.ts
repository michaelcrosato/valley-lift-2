import { Vector3, Vector4 } from 'three';
import { vec3, type World } from '#kernel/index.ts';
import { siteQuat, siteSpot } from '#world/site.ts';
import { hourOf, isDark, lightsOn } from '#features/clock/api.ts';
import { dinAt } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { astir, passing } from '#features/people/api.ts';
import { CLOTHS, PLACES, townOf, WINDOWS } from '#features/places/api.ts';
import { windAt } from '#features/weather/api.ts';
import { Doors } from '#view/doors.ts';
import { defineView } from '#view/feature.ts';
import { Plume, puffsFor, smoke, type Puff } from '#view/puffs.ts';
import { Cloth } from '#view/recolour.ts';
import { solidsFor } from '#view/solid.ts';
import { GLAZING } from './api.ts';
import { clockTurns } from './clock.ts';
import { spots } from './layout.ts';
import { Falls } from './view/eaves.ts';

/** A helicopter over the roofs at night: the share of windows that light up, and seconds until then and until all is quiet. */
const WOKEN = 0.6;
const WAKES = 9;
const CALMS = 100;
/** How loud that has to be, see `dinAt`. */
const LOUD = 0.25;

/** Which way each face of the clock tower looks. */
const FACES = [new Vector3(0, 0, -1), new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(-1, 0, 0)];

export default defineView({
  id: 'sorrel',
  order: 50,
  async create(ctx) {
    const { stage, assets } = ctx;
    const { world } = ctx.sim;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/sorrel.glb')]);
    const place = world.content(PLACES).get('sorrel')!;
    const base = world.use(Ground).height(place.x, place.z);
    const awake = { value: 0 };
    const reach = { near: true, mid: true, far: true };
    const parts = file.scene.children.map((c) => c.name);
    const own = parts.filter((name) => name.startsWith('window-'));
    const rest = parts.filter((name) => !own.includes(name) && name !== 'windows');
    const town = solids.build(file, { reach, awake, only: rest });
    const { root, part } = town;
    root.position.copy(siteSpot(place, base));
    root.quaternion.copy(siteQuat(place));
    stage.scene.add(root);
    const windows = own.map((name) => {
      const lit = { value: 0 };
      root.add(solids.build(file, { reach: { near: true }, awake: lit, only: [name] }).root);
      return { name, lit };
    });
    // Those that are boarded up, or have glass by now. Behind the first of them there is a room with everything in it.
    const desk = part('desk');
    const counts = { value: new Vector4() };
    root.add(solids.build(file, { awake, counts, only: ['windows'], quiet: ['windows'] }).root);
    const doors = new Doors(stage, place, spots, town);
    const falls = new Falls(stage, world, place, root);
    /** The share of them that something has woken up. */
    let stir = 0;

    // The mast you brought. It stands once they are on the net.
    const aerial = part('aerial');
    // What hangs over the front of the market table is what the awning is made of.
    const awning = new Cloth(part('awning'));
    const lengths = part('lengths');
    const hands = FACES.map((out, i) => ({ out, hour: part(`hour-${i}`), minute: part(`minute-${i}`) }));
    const wind = (world: World): void => {
      const { hour, minute } = clockTurns(world);
      for (const h of hands) {
        h.hour.quaternion.setFromAxisAngle(h.out, -hour);
        h.minute.quaternion.setFromAxisAngle(h.out, -minute);
      }
    };

    // Kitchen fires, and wet hay on embers, which shows a pilot where to land and which way the wind blows.
    root.updateMatrixWorld();
    const puffs = puffsFor(stage);
    const air = vec3();
    const plume = (name: string, rate: number, o: Parameters<typeof smoke>[3], reach: number) => {
      const at = root.localToWorld(part(name).position.clone());
      const make = (chance: () => number): Puff => smoke(chance, at, windAt(air, ctx.sim.world, at), o);
      return { at, plume: new Plume(puffs, { rate, life: o.life, reach, make }) };
    };
    const chimneys = [0, 1, 2].map((i) =>
      plume(
        `smoke-${i}`,
        3.5,
        { warm: 1.3, size: 6, life: 11, thick: 0.15, colour: [0.5, 0.51, 0.54] },
        1500,
      ),
    );
    const sign = plume(
      'smoke-sign',
      15,
      { warm: 1.7, size: 7.5, life: 10, thick: 0.24, colour: [0.82, 0.8, 0.74] },
      2600,
    );

    return {
      frame({ dt, world }) {
        const eye = stage.camera.position;
        for (const c of chimneys) c.plume.frame(dt, eye.distanceTo(c.at));
        // They have kept it going day and night, in case anybody comes. With a radio, they know when.
        const heard = onNet('sorrel')(world);
        const to = world.state(Jobs).active?.to;
        const due = !heard || (to !== undefined && townOf(world, to) === 'sorrel');
        sign.plume.frame(dt, due ? eye.distanceTo(sign.at) : Infinity);
        aerial.visible = heard;
        const blue = world.content(CLOTHS).get('sorrel-awning')?.(world);
        awning.dye(blue);
        lengths.visible = blue !== undefined;
        wind(world);
        // A town that has nobody to talk to keeps its shutters closed. The more it has to look forward to, and to burn,
        // the more windows are lit.
        const share = world.content(WINDOWS).get('sorrel')?.(world) ?? 1;
        const lit = lightsOn(hourOf(world)) * share * (heard ? 1 : 0.6);
        // Noise wakes most of them. For good news everybody gets up.
        const news = astir(world, 'sorrel') ? 1 : 0;
        const goal = Math.max(news, dinAt(world, place.x, place.z) > LOUD ? WOKEN : 0);
        stir = goal > stir ? Math.min(goal, stir + dt / WAKES) : Math.max(goal, stir - dt / CALMS);
        awake.value = Math.max(lit, isDark(world) ? stir : 0);
        for (const w of windows) w.lit.value = world.content(WINDOWS).get(w.name)?.(world) ?? awake.value;
        const { off, glass } = world.content(GLAZING).get('sorrel')?.(world) ?? { off: 0, glass: 0 };
        counts.value.set(off, glass, 0, 0);
        desk.visible = off > 0;
        doors.frame(dt, isDark(world), (spot) => passing(world, place, place.spots![spot]!));
        falls.frame(world, dt);
      },
    };
  },
});
