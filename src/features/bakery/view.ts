import { Vector3, type Object3D } from 'three';
import { clamp, damp, DEG, lerp, noise1, smoothstep, vec3 } from '#kernel/index.ts';
import { siteQuat, siteSpot } from '#world/site.ts';
import { hourOf, hoursAt, lightsOn } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { PLACES } from '#features/places/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { flame, Plume, puffsFor, smoke } from '#view/puffs.ts';
import { solidsFor } from '#view/solid.ts';
import { Bakery, burns, type BakeryData } from './api.ts';
import { loavesOf, SHUT } from './oven.ts';
import { baking, SELLS_AT, TOWN } from './town.ts';

/** Nobody sees any of it from further away than this, metres, except for the smoke. */
const SEEN = 420;
const SMOKE = 6000;
/** Seconds that smoke hangs in the air, when the fire is nearly out and when it is at its hottest. */
const LASTS = [18, 60] as const;
/** How far the shutters swing: the lower one down into a counter, the upper one up into a roof that sheds rain. */
const DOWN = -90 * DEG;
const UP = 76 * DEG;
/** How fast, a second, and seconds from one loaf to the next when they are set out. */
const PACE = 2.6;
const LAYS = 0.7;
/** The most of them there is room for on the counter. */
const LAID = 8;
/** The light of the oven and the lantern, as it falls out into the street, and the edges of the patch it makes. */
const GLOW = new Vector3(46, 23, 8);
const FULL = Math.cos(0.42);
const GONE = Math.cos(1.0);
/** The sign swings once in so many seconds, and comes to rest within a few of them. */
const SWINGS = 1.5;
const RESTS = 0.55;

/** What stands in the oven's mouth while the bread is in it. */
const lidOn = (s: BakeryData, now: number): boolean => baking(s) && now - s.batch!.lit > SHUT;

/** Oleg's bakery: a stack that smokes when there is flour, and a hatch in the wall behind which one sees him at it. */
export default defineView({
  id: 'bakery',
  order: 51,
  async create(ctx) {
    const { stage, assets } = ctx;
    const { world } = ctx.sim;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/bakery.glb')]);
    const place = world.define(PLACES, TOWN);
    const { root, part, lamps } = solids.build(file, { reach: { near: true, mid: true } });
    root.position.copy(siteSpot(place, world.use(Ground).height(place.x, place.z)));
    root.quaternion.copy(siteQuat(place));
    stage.scene.add(root);
    root.updateMatrixWorld();

    // Everything there turns about lines along the wall. Whoever sells looks straight out of it.
    const turn = place.spots![SELLS_AT]!.turn * DEG;
    const along = new Vector3(Math.cos(turn), 0, Math.sin(turn));
    const out = new Vector3(Math.sin(turn), 0, -Math.cos(turn)).applyQuaternion(root.quaternion);
    const swing = (o: Object3D, angle: number): void => void o.quaternion.setFromAxisAngle(along, angle);

    const [counter, awning, sign] = [part('counter'), part('awning'), part('sign')];
    const [props, chains, rack, fire, lid] = ['props', 'chains', 'rack', 'fire', 'lid'].map(part) as [
      ...[Object3D, Object3D, Object3D, Object3D, Object3D],
    ];
    const loaves = Array.from({ length: LAID }, (_, i) => part(`loaf-${i}`));
    const hearth = lamps.get('hearth')!;
    const lantern = [...lamps].find(([name]) => name !== 'hearth')![1];
    const spill = stage.lamps.hang(part('light'), [0, -0.3, 0], {
      ...{ colour: GLOW, level: 0, reach: 11, glow: 0 },
      beam: { aim: out.clone().setY(-0.55).normalize(), full: FULL, gone: GONE },
    });

    const puffs = puffsFor(stage);
    const air = vec3();
    const top = root.localToWorld(part('smoke').position.clone());
    const mouth = root.localToWorld(fire.position.clone());
    // Out of a wide stack and hot: on a cold morning it stands above the fog that hides the town.
    const plume = new Plume(puffs, {
      ...{ rate: 6, life: LASTS[1], reach: SMOKE },
      make(chance) {
        const hot = burns(ctx.sim.world);
        const grey = smoke(chance, top, windAt(air, ctx.sim.world, top), {
          ...{ warm: lerp(0.9, 5.4, hot), size: lerp(5, 17, hot), life: lerp(...LASTS, hot) },
          ...{ thick: lerp(0.05, 0.42, hot), colour: [0.38, 0.365, 0.36] },
        });
        // It fills the stack from the beginning, and rises slowly enough for one puff to touch the next.
        return { ...grey, vy: 0.55 * grey.vy, size: 1.2, even: 1 };
      },
    });
    const still = { x: 0, z: 0 };
    const beside = along.clone().applyQuaternion(root.quaternion);
    const flames = new Plume(puffs, {
      ...{ rate: 7, life: 1, reach: 90 },
      make(chance) {
        const off = (chance() - 0.5) * 0.36;
        const at = { x: mouth.x + beside.x * off, y: mouth.y, z: mouth.z + beside.z * off };
        // Under a low vault they lick along it and out, instead of standing up.
        return { ...flame(chance, at, still, 0.26), vy: 0.24 + 0.2 * chance(), wy: 0.3 };
      },
    });

    /** How far the counter and the awning are open, and how many loaves lie there. */
    let low = 0;
    let high = 0;
    let shown = 0;
    let fresh = true;
    let angle = 0;
    let speed = 0;
    const blast = { x: 0, z: 0 };
    const wind = vec3();
    const hung = root.localToWorld(sign.position.clone());

    /** It hangs from two hooks and swings to and fro in front of the wall. */
    const sway = (dt: number, time: number, on: { readonly x: number; readonly z: number }): void => {
      const push = on.x * out.x + on.z * out.z;
      const gust =
        push * (1 + 0.5 * noise1(time * 0.7, 675)) + 0.5 * noise1(time * 1.9, 676) * Math.hypot(on.x, on.z);
      const w = (2 * Math.PI) / SWINGS;
      // Up to a gale it hardly lifts, and under a helicopter it stands on end.
      const goal = Math.atan(0.011 * gust * Math.abs(gust));
      for (let left = Math.min(dt, 0.25); left > 0; left -= 1 / 60) {
        const h = Math.min(left, 1 / 60);
        speed += (w * w * (goal - angle) - 2 * RESTS * speed) * h;
        angle = clamp(angle + speed * h, -1.3, 1.3);
      }
      swing(sign, -angle);
    };

    return {
      frame({ dt, time, world }) {
        const eye = stage.camera.position;
        const s = world.state(Bakery);
        const hot = burns(world);
        const now = hoursAt(world);
        const away = eye.distanceTo(hung);
        plume.frame(dt, eye.distanceTo(top), hot > 0.03);
        root.visible = away < SEEN;
        if (!root.visible) return;

        const works = baking(s) || s.open;
        const step = (from: number, to: number): number =>
          fresh || Math.abs(from - to) < 0.004 ? to : damp(from, to, PACE, dt);
        // First the roof, and then the counter under it. The other way round in the evening.
        high = step(high, works || low > 0.05 ? 1 : 0);
        low = step(low, s.open && high > 0.9 ? 1 : 0);
        swing(awning, UP * high);
        swing(counter, DOWN * low);
        props.visible = high > 0.985;
        chains.visible = low > 0.985;

        // As many on the counter as there are left of the batch.
        const all = s.batch ? loavesOf(s.batch.kg) : 1;
        const goal = s.open && low > 0.985 ? Math.ceil((LAID * s.loaves) / all) : 0;
        shown = fresh ? goal : goal > shown ? Math.min(goal, shown + dt / LAYS) : goal;
        for (const [i, loaf] of loaves.entries()) loaf.visible = i < Math.floor(shown);
        rack.visible = s.loaves > LAID;

        const shut = lidOn(s, now);
        lid.visible = shut;
        fire.visible = hot > 0.04 && !shut;
        const burning = smoothstep(0.55, 0.8, hot);
        flames.frame(dt, away, burning > 0.1 && !shut);
        // What comes out through the cracks round the lid is hardly anything.
        const red = (shut ? 0.08 : 1) * (0.25 * smoothstep(0, 0.4, hot) + 0.75 * burning);
        hearth.level = red;
        const late = works ? lightsOn(hourOf(world)) : 0;
        lantern.level = late;
        spill.level = high * (0.45 * red + 0.55 * late);

        windAt(wind, world, hung);
        stage.wash(blast, hung.x, hung.y, hung.z);
        sway(dt, time, { x: wind.x + blast.x, z: wind.z + blast.z });
        fresh = false;
      },
      event(e) {
        if (e.type === 'clock:passed') fresh = true;
      },
      reset() {
        fresh = true;
      },
    };
  },
});
