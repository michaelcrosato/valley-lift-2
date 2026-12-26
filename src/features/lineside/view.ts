import { Matrix4, Vector3, type Object3D } from 'three';
import { clamp01, damp, lerp, smoothstep, TAU, vec3, type World } from '#kernel/index.ts';
import { isDark } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { findPerson, type PersonData } from '#features/people/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { flame, Plume, puffsFor, smoke } from '#view/puffs.ts';
import { solidsFor } from '#view/solid.ts';
import { Lineside, type Camp, type Does, type Hearth, type LinesideData } from './api.ts';
import { inCamp, SEAT, TURNED } from './camp.ts';
import { besideCart, cartAt } from './cart.ts';
import { fire } from './fire.ts';
import { shareOf } from './steps.ts';
import { stopAt } from './stops.ts';
import { inArms, ladderAt, unfolds } from './view/ladder.ts';
import { HE } from './work.ts';

/** Metres from which nobody makes out a cart any more, or a lean-to. */
const SEEN = 420;
const CAMP = 900;
/** The radius of its wheels, and where its legs stand behind them. */
const WHEEL = 0.45;
const SIDE = 0.475;
const LEGS = 0.84;
/** He lifts the bar a little to push it. */
const LIFTED = 0.045;
/** The kettle is that high above the ground. */
const BURIED = 0.34;

const right = new Vector3();
const up = new Vector3();
const back = new Vector3();
const basis = new Matrix4();

/** How far something of his camp is up, 0 to 1. */
const upTo = (world: World, s: LinesideData, up: Does, down: Does): number =>
  s.does === up ? shareOf(world, s) : s.does === down ? 1 - shareOf(world, s) : 1;

/** Emil's cart and his ladder on the far bank of Six Arch, and the camp he makes beside the road in the evening. */
export default defineView({
  id: 'lineside',
  order: 64,
  async create(ctx) {
    const { stage, assets } = ctx;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/lineside.glb')]);
    const near = { reach: { near: true, mid: true } } as const;
    const cart = solids.build(file, { ...near, only: ['cart'] });
    const low = solids.build(file, { ...near, only: ['ladder-low'] }).root;
    const high = solids.build(file, { ...near, only: ['ladder-high'] }).root;
    low.add(high);
    const shelter = solids.build(file, { ...near, only: ['shelter'] });
    const stool = solids.build(file, { ...near, only: ['stool'] }).root;
    const ring = solids.build(file, { ...near, only: ['fire'] });
    stage.scene.add(cart.root, low, shelter.root, stool, ring.root);

    const wheels = cart.part('cart-wheels');
    const roll = cart.part('cart-roll');
    const lantern = cart.part('cart-lantern');
    const embers = ring.part('fire-embers');
    const glow = ring.lamps.get('lamp-fire')!;
    const flick = glow.level;
    /** How far the bar is up. */
    let bar = 0;

    /** Puts something down on the land, as level as that is there. */
    const lay = (what: Object3D, x: number, z: number, heading: number, wide: number, long: number): void => {
      const ground = ctx.sim.world.use(Ground);
      const y = ground.height(x, z);
      const [c, s] = [Math.cos(heading), Math.sin(heading)];
      const at = (a: number, b: number): number => ground.height(x + a * c - b * s, z + a * s + b * c);
      right.set(c * 2 * wide, at(wide, 0) - at(-wide, 0), s * 2 * wide).normalize();
      back.set(-s * 2 * long, at(0, long) - at(0, -long), c * 2 * long).normalize();
      up.crossVectors(back, right).normalize();
      back.crossVectors(right, up);
      what.position.set(x, y, z);
      what.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, back));
    };

    /** Whether somebody could see something at a spot. */
    const seen = (at: { readonly x: number; readonly z: number }, from: number): boolean =>
      Math.hypot(at.x - stage.camera.position.x, at.z - stage.camera.position.z) < from;

    /** The lean-to goes up and down, and the stool opens. */
    let camp: Camp | null = null;
    const pitch = (s: LinesideData, world: World): void => {
      const share = s.pitched || s.does === 'pitches' ? upTo(world, s, 'pitches', 'packs') : 0;
      const shows = s.camp !== null && share > 0.01;
      if (camp !== (shows ? s.camp : null)) {
        camp = shows ? s.camp : null;
        if (camp) {
          lay(shelter.root, camp.x, camp.z, camp.heading, 1.2, 1);
          const { x, z } = inCamp(camp, SEAT);
          lay(stool, x, z, camp.heading + TURNED, 0.2, 0.17);
          const middle = inCamp(camp, { x: 0, z: 0.28 });
          stage.land.press('lineside.camp', { ...middle, heading: camp.heading, wide: 2.5, long: 1.7 });
        } else stage.land.press('lineside.camp', undefined);
      }
      shelter.root.visible = camp !== null && seen(camp, CAMP);
      stool.visible = camp !== null && s.stool && seen(camp, SEEN);
      if (!camp) return;
      shelter.root.scale.y = Math.max(0.03, smoothstep(0.1, 0.8, share));
      const asleep = s.does === 'sleeps';
      shelter.part('shelter-asleep').visible = asleep;
      shelter.part('shelter-made').visible = !asleep;
      const { high, deep } = unfolds(upTo(world, s, 'opens', 'folds'));
      stool.scale.set(1, high, deep);
    };

    /** The stones come up out of the grass while he kneels before them, and stay when he goes on. */
    let hearth: Hearth | null = null;
    let floor = 0;
    const build = (s: LinesideData, world: World): void => {
      if (hearth !== s.hearth) {
        hearth = s.hearth;
        if (hearth) lay(ring.root, hearth.x, hearth.z, hearth.heading, 0.4, 0.4);
        floor = ring.root.position.y;
        stage.land.press('lineside.fire', hearth ? { ...hearth, wide: 1.1, long: 1.1 } : undefined);
      }
      ring.root.visible = hearth !== null && seen(hearth, CAMP);
      const share = s.does === 'lights' ? shareOf(world, s) : 1;
      ring.root.position.y = floor - BURIED * (1 - smoothstep(0, 0.62, share));
      ring.root.updateMatrixWorld();
    };

    const puffs = puffsFor(stage);
    const wind = vec3();
    const from = vec3();
    let burns = 0;
    let rain = 0;
    let look = 0;
    const smoulder = { warm: 1.2, size: 3.4, life: 7, thick: 0.13, colour: [0.42, 0.43, 0.46] } as const;
    const plume = new Plume(puffs, {
      ...{ rate: 4, life: smoulder.life, reach: 900 },
      make: (chance) => smoke(chance, from, windAt(wind, ctx.sim.world, from), smoulder),
    });
    const flames = new Plume(puffs, {
      ...{ rate: 9, life: 1, reach: 420 },
      make(chance) {
        const a = chance() * TAU;
        const r = 0.17 * Math.sqrt(chance());
        const at = { x: from.x + Math.cos(a) * r, y: from.y - 0.28, z: from.z + Math.sin(a) * r };
        return flame(
          chance,
          at,
          windAt(wind, ctx.sim.world, from),
          (0.13 + 0.16 * chance()) * (0.4 + 0.6 * burns),
        );
      },
    });

    /** Between two steps of the simulation he is where he is drawn, and so is what he pushes. */
    const lag = (p: PersonData | undefined, alpha: number): { x: number; z: number } =>
      p ? { x: lerp(p.x0, p.x, alpha) - p.x, z: lerp(p.z0, p.z, alpha) - p.z } : { x: 0, z: 0 };

    return {
      frame({ dt, alpha, world }) {
        const s = world.state(Lineside);
        const eye = stage.camera.position;
        const him = findPerson(world, HE);
        const p = him?.busy === 'lineside' ? him : undefined;
        cart.root.visible = low.visible = false;
        if (s.cart) {
          const at = cartAt(s.cart);
          const rolls = s.does === 'rolls';
          const off = rolls ? lag(p, alpha) : { x: 0, z: 0 };
          const [x, z] = [at.x + off.x, at.z + off.z];
          if (Math.hypot(x - eye.x, z - eye.z) < SEEN) {
            const ground = world.use(Ground);
            const y = (a: number, b: number): number => ground.height(a, b, at.y ?? undefined);
            const [c, k] = [Math.cos(at.heading), Math.sin(at.heading)];
            bar = damp(bar, rolls && p?.push === true ? 1 : 0, 5, dt);
            const [l, r] = [y(x - SIDE * c, z - SIDE * k), y(x + SIDE * c, z + SIDE * k)];
            const axle = (l + r) / 2;
            const legs = y(x - LEGS * k, z + LEGS * c) - axle + LIFTED * LEGS * bar;
            right.set(2 * SIDE * c, r - l, 2 * SIDE * k).normalize();
            back.set(-LEGS * k, legs, LEGS * c).normalize();
            up.crossVectors(back, right).normalize();
            back.crossVectors(right, up);
            cart.root.visible = true;
            cart.root.position.set(x, axle, z);
            cart.root.quaternion.setFromRotationMatrix(basis.makeBasis(right, up, back));
            wheels.rotation.x = -s.cart.rolled / WHEEL;
            roll.visible = !s.pitched && s.does !== 'pitches' && s.does !== 'loads';
            roll.position.set(0, 0, 0);
            if (s.does === 'unloads' && p) {
              const to = inArms(at, p);
              roll.position.set(to.x, to.y, to.z).multiplyScalar(smoothstep(0.35, 1, shareOf(world, s)));
            }
            lantern.visible = isDark(world) && s.does !== 'sleeps';

            low.visible = p?.holds?.kind !== 'ladder';
            const here = p ?? { ...at, heading: 0 };
            const stop = s.pole === null ? undefined : stopAt(world, s.pole);
            const { along } = besideCart(s.cart, stop?.ladder.foot ?? here);
            const l0 = ladderAt(
              s.does,
              shareOf(world, s),
              { at: cart.root.position, heading: at.heading, along },
              { at: { x: here.x, y: p?.y ?? y(here.x, here.z), z: here.z }, heading: here.heading },
              stop?.ladder,
            );
            low.position.copy(l0.p);
            low.quaternion.set(l0.q.x, l0.q.y, l0.q.z, l0.q.w);
            high.position.set(0, l0.slid, 0);
          }
        }
        pitch(s, world);
        build(s, world);
        if ((look -= dt) < 0 || s.does === 'lights') {
          look = 0.5;
          burns = fire(world, s);
          rain = hearth ? rainAt(world, hearth.x, hearth.z) : 0;
        }
        embers.visible = burns > 0.03;
        glow.level = flick * clamp01(burns);
        const { x, y, z } = ring.root.position;
        Object.assign(from, { x, y: y + 0.42, z });
        const away = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
        plume.frame(dt, away, burns > 0.05 && rain < 0.5);
        flames.frame(dt, away, burns > 0.1);
      },
      reset() {
        camp = hearth = null;
        stage.land.press('lineside.camp', undefined);
        stage.land.press('lineside.fire', undefined);
        look = 0;
        bar = 0;
      },
    };
  },
});
