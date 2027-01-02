import {
  clamp,
  damp,
  dampAngle,
  lerp,
  quat,
  quatToHeading,
  rotate3,
  smoothstep,
  vec3,
  wrapAngle,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { Vector4 } from 'three';
import { Hanging, mine, playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { between, Body, Physics } from '#features/physics/api.ts';
import { aside, closeUp } from '#ui/aside.ts';
import { screen } from '#ui/screens.ts';
import { settings } from '#ui/settings.ts';
import { defineView } from '#view/feature.ts';
import { BENEATH, SHOTS, type Below, type Shot } from './api.ts';
import { Over } from './over.ts';
import { Parked } from './parked.ts';
import { Round } from './round.ts';
import { Tow } from './tow.ts';

/** Where you can watch from. The button goes round them. */
const VIEWS = ['chase', 'close', 'nose'] as const;
type ViewName = (typeof VIEWS)[number];

const CHASE: Record<Exclude<ViewName, 'nose'>, { back: number; up: number; aim: number; fov: number }> = {
  chase: { back: 15.2, up: 3.5, aim: 1.5, fov: 50 },
  close: { back: 10.8, up: 3.1, aim: 0.9, fov: 58 },
};
/**
 * With something on a line under the machine the picture has to hold both, from the rotor down to the load. In lengths of
 * the line: how far back the eye goes, and how far down the line it is. And in metres: how much above that it looks, and
 * how much less at speed, when the load trails behind and comes closer. It then stays clear of what is written along the
 * bottom.
 */
const SLUNG = { chase: 2.9, close: 2.2, down: 0.6, aim: 0.2, fast: 0.9 } as const;
/** Where the third eye goes then, once it is a matter of centimetres: before the hook, looking down along the line. */
const BELLY = { y: -1.42, z: -0.62 } as const;
const STRAIGHT = 1.53;
/** Or down at somebody who reaches up to the hook: they are a little behind the eye. */
const BACK = 1.8;
/**
 * Somebody stands under it and reaches up: how far the eye goes round, how far back it is and how much higher than what it
 * looks at, which is so far below the middle of the machine, or so high above their feet: that much of the look stays with
 * them when the machine moves. It begins and is complete at so many metres from them, and at such heights of the skids.
 */
const UNDER = {
  ...{ round: 0.5, back: { chase: 11.4, close: 9 }, up: 1.5, down: 1.75, arms: 2.4, holds: 0.45, fov: 48 },
  away: [15, 6],
  high: [13, 6.5],
} as const;
/** Metres around the machine that trees keep out of when they stand in front of it. */
const ROOM = 5.5;
/** And how far for a person whom the camera has walked up to. */
const PERSON = 2.4;
/** So many times as high, to look over the machine at something further away. */
const HIGHER = 1.25;
/** The lens when it has walked up to somebody. */
const PORTRAIT = 33;
/** Seconds the film is exposed for each picture. Longer smears more. */
const SHUTTER = 1 / 80;
/** Seconds after the last touch before a dragged view swings back behind the tail. */
const REST = 2.2;
/** How fast a knock swings to and fro, radians a second, and how fast it dies. */
const SWING = 34;
const DIES = 6.2;

export default defineView({
  id: 'camera',
  order: 90,
  create(ctx) {
    const { stage, input } = ctx;
    const { camera } = stage;
    const p = vec3();
    const q = quat();
    const v = vec3();
    let view: ViewName = 'chase';
    let fresh = true;
    let yaw = 0;
    let turning = 0;
    let slope = 0;
    let near = 0;
    let above = 0;
    let parked = 1;
    let lean = 0;
    let speedy = 0;
    let lift = 0;
    /** Metres down to what hangs under it, and how much of the look goes there. */
    let deep = 0;
    let belly = 0;
    /** How much of the look goes in under it, at whom, and from which side. */
    let under = 0;
    let flanks = 1;
    const feet = vec3();
    let orbitX = 0;
    let orbitY = 0;
    let dragX = 0;
    let dragY = 0;
    let rest = REST;
    let still = 0;
    let shown = 0;
    /** The last knock: metres sideways and up, and how long ago. */
    const knock = { x: 0, y: 0, ago: 9 };
    const beside = new Parked();
    const watched = new Vector4();
    const round = new Round();
    const houses = new Over();
    const tow = new Tow();
    const hit = (x: number, y: number): void => {
      const left = Math.exp(-DIES * knock.ago);
      if (Math.hypot(x, y) > Math.hypot(knock.x, knock.y) * left) Object.assign(knock, { x, y, ago: 0 });
    };

    /** It is somewhere else for now. When it comes back it is there at once. */
    const away = (): void => {
      fresh = true;
      stage.subject.w = 0;
      beside.reset();
      closeUp.value = false;
    };

    /** Keeps the eye above the ground, and rises before it gets there. */
    const clear = (
      ground: { top(x: number, z: number, from: number): number },
      x: number,
      z: number,
      y: number,
    ): number => {
      let low = ground.top(x, z, y);
      for (const [dx, dz] of [
        [2.5, 0],
        [-2.5, 0],
        [0, 2.5],
        [0, -2.5],
      ] as const)
        low = Math.max(low, ground.top(x + dx, z + dz, y) - 0.4);
      return Math.max(0, low + 1.5 - y);
    };

    return {
      reset() {
        fresh = true;
        view = 'chase';
        orbitX = orbitY = dragX = dragY = 0;
        knock.ago = 9;
        beside.reset();
        round.reset();
        houses.reset();
      },
      event(e) {
        const { world } = ctx.sim;
        const side = Math.random() < 0.5 ? -1 : 1;
        if (e.type === 'player:ready') {
          fresh = true;
          beside.reset();
        }
        // The ground comes from below. Anything else comes from wherever it was.
        if (e.type === 'flight:touchdown' && mine(world, e.data))
          hit(0, -Math.min(0.3, Math.max(0, e.data.speed - 0.35) * 0.075));
        else if (e.type === 'flight:damage' && mine(world, e.data))
          hit(side * (0.1 + 0.4 * e.data.amount), 0.08 - 0.3 * Math.random());
        else if (e.type === 'flight:crash' && mine(world, e.data)) hit(side * 0.55, 0.2);
        else if (e.type === 'flight:impact' && mine(world, e.data))
          hit(side * 0.15, -Math.min(0.7, e.data.speed * 0.05));
      },
      frame({ dt, time, alpha, world }) {
        const craft = playerCraft(world);
        if (!craft) return;
        stage.aside = fresh ? aside.value : damp(stage.aside, aside.value, 5, dt);
        stage.shutter = settings.smear.value ? SHUTTER : 0;
        const ground = world.use(Ground);
        const physics = world.use(Physics);
        const b = world.need(craft.entity, Body);
        const { read, stick, wrecked } = craft.craft;
        between(b, alpha, p, q);
        const heading = quatToHeading(q);
        const speed = Math.hypot(b.v.x, b.v.z);

        if (screen.value === 'title' || screen.value === 'loading') {
          // Round the camp in the morning light, low, as if walking.
          shown += dt;
          const a = heading + 2.45 + Math.sin(shown * 0.045) * 0.5;
          const far = 12.5 + Math.sin(shown * 0.031 + 1) * 1.6;
          const x = p.x + Math.sin(a) * far;
          const z = p.z - Math.cos(a) * far;
          const y = ground.top(x, z) + 1.75 + 0.5 * Math.sin(shown * 0.05 + 2);
          camera.fov = 40 * wide(camera.aspect);
          camera.position.set(x, y, z);
          camera.up.set(0, 1, 0);
          camera.lookAt(p.x + Math.cos(a) * 2.6, p.y + 0.9, p.z + Math.sin(a) * 2.6);
          stage.focus.set(p.x, p.y, p.z);
          stage.sharp.copy(stage.focus);
          camera.updateProjectionMatrix();
          away();
          return;
        }

        const shot = composed(world);
        if (shot) {
          const { at, to, lens } = shot;
          camera.fov = lens * wide(camera.aspect);
          camera.position.set(at.x, at.y, at.z);
          camera.up.set(0, 1, 0);
          camera.lookAt(to.x, to.y, to.z);
          stage.focus.set(p.x, p.y, p.z);
          stage.sharp.set(to.x, to.y, to.z);
          stage.aside = 0;
          camera.updateProjectionMatrix();
          away();
          return;
        }

        if (input.take('view')) view = VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]!;
        if (input.take('recentre')) {
          dragX = dragY = 0;
          rest = REST;
        }

        // ---- looking around

        const k = settings.lookSpeed.value;
        const flip = settings.invertLook.value ? -1 : 1;
        const stickX = input.axes.lookX;
        const stickY = input.axes.lookY * flip;
        if (input.drag.x !== 0 || input.drag.y !== 0) {
          dragX = clamp(dragX + input.drag.x * k, -Math.PI, Math.PI);
          dragY = clamp(dragY + input.drag.y * k * flip, -0.9, 1.2);
          rest = 0;
        } else rest += dt;
        // Parked, it stays where you left it. In the air it comes back, so you can see where you are going.
        if (rest > REST && speed > 3) {
          dragX = damp(dragX, 0, 1.6, dt);
          dragY = damp(dragY, 0, 1.6, dt);
        }
        orbitX = damp(orbitX, stickX * 2.5, 6.5, dt);
        orbitY = damp(orbitY, stickY * 0.85, 6.5, dt);
        beside.step(world, craft, dt, Math.abs(dragX) + Math.abs(dragY) > 0.03);
        closeUp.value = view !== 'nose' && beside.close > 0.35;
        const lookX = orbitX + dragX + (view === 'nose' ? 0 : beside.swing);
        const lookY = orbitY + dragY;

        // ---- following

        // Behind the nose when slow. At speed, partly behind the direction of travel, so a slide can be seen.
        const course = Math.atan2(b.v.x, -b.v.z);
        const ahead = Math.cos(wrapAngle(course - heading));
        const along = smoothstep(9, 24, speed) * smoothstep(0.2, 0.7, ahead);
        // A wreck may tumble as it likes. Whoever watches it stands still.
        if (!wrecked) round.reset();
        const rests = wrecked && !fresh ? round.step(world, b.p, b.v, yaw, dt) : undefined;
        const behind = wrecked && !fresh ? yaw : heading + wrapAngle(course - heading) * 0.5 * along;
        const want = rests ?? behind;
        if (fresh) {
          yaw = want;
          turning = slope = lean = speedy = near = above = lift = deep = belly = under = 0;
          parked = read.landed ? 1 : 0;
          tow.reset(p, b.v);
        }
        tow.step(p, b.v, dt);
        // A spring with no bounce. It starts gently, so small corrections in the hover do not swing the view.
        const stiff = rests !== undefined ? 0.55 : wrecked ? 1.2 : 5.4;
        turning += (wrapAngle(want - yaw) * stiff * stiff - turning * 2 * stiff) * Math.min(dt, 0.05);
        yaw = wrapAngle(yaw + turning * Math.min(dt, 0.05));
        if (dt > 0.05) yaw = dampAngle(yaw, want, stiff * 0.5, dt - 0.05);

        slope = damp(slope, clamp(Math.atan2(b.v.y, Math.max(speed, 9)), -0.6, 0.6), 1.7, dt);
        speedy = damp(speedy, smoothstep(6, 58, speed), 1.5, dt);
        const roll = Math.asin(clamp(rotate3(v, q, { x: 1, y: 0, z: 0 }).y, -1, 1));
        lean = damp(lean, roll * lerp(0.13, 0.24, speedy), 4, dt);
        parked = damp(parked, read.landed && read.landedFor > 1 ? 1 : 0, 1.1, dt);
        // What hangs under it is what has to be put down somewhere.
        const hangs = world.get(craft.entity, Hanging);
        const down = hangs ? Math.max(0, -hangs.off.y) : 0;
        deep = fresh ? down : damp(deep, down, down > deep ? 2.4 : 0.9, dt);
        const height = hangs ? Math.min(read.height, hangs.low) : read.height;
        // Low and slow, it rises and looks down, so the pad and the skids are in view. Whoever pushes forward is not
        // landing and wants to see what is ahead.
        const landing =
          (1 - smoothstep(5, 24, height)) *
          (1 - smoothstep(6, 17, speed)) *
          (1 - smoothstep(0.25, 0.75, stick.pitch)) *
          (1 - parked);
        near = damp(near, landing, 1.3, dt);
        // Standing still higher up, it climbs and looks down on what the machine stands over: the pad one wants to get to,
        // or the hole it blows into fog. A strip of the sky stays in the picture.
        const standing =
          smoothstep(9, 26, height) *
          (1 - smoothstep(70, 150, height)) *
          (1 - smoothstep(4, 11, speed)) *
          (1 - smoothstep(0.2, 0.6, Math.abs(stick.pitch))) *
          (1 - parked);
        above = damp(above, standing, standing > above ? 0.8 : 2.2, dt);

        const who = beneath(world, craft.entity);
        if (who) {
          Object.assign(feet, { x: who.x, y: who.y, z: who.z });
          if (under < 0.02) flanks = who.side;
        }
        const { away: far, high } = UNDER;
        const looksIn = who
          ? (1 - smoothstep(far[1], far[0], Math.hypot(p.x - who.x, p.z - who.z))) *
            (1 - smoothstep(high[1], high[0], read.height)) *
            (1 - parked)
          : 0;
        under = damp(under, looksIn, looksIn > under ? 1.7 : 0.8, dt);

        still = damp(still, wrecked ? 0 : settings.shake.value ? read.shake : 0, 7, dt);
        const jx = Math.sin(time * 71.3) * 0.6 + Math.sin(time * 113.7 + 1) * 0.4;
        const jy = Math.sin(time * 83.1 + 2) * 0.6 + Math.sin(time * 127.9 + 4) * 0.4;
        knock.ago += dt;
        const swing = settings.shake.value
          ? Math.exp(-DIES * knock.ago) * Math.sin(Math.min(knock.ago, 9) * SWING)
          : 0;
        const kx = knock.x * swing;
        const ky = knock.y * swing;
        // Rough air throws the eye about too, a moment behind the machine.
        const rough = settings.shake.value ? 1 : 0;
        const nod = read.bump * 0.0026 * rough;
        const tilt = read.sway * 0.0034 * rough;

        // From inside a tumbling wreck there would be nothing to see but tumbling.
        const from = view === 'nose' && wrecked ? 'chase' : view;
        stage.focus.set(p.x, p.y, p.z);
        stage.sharp.copy(stage.focus);
        stage.subject.set(p.x, p.y - deep * 0.5, p.z, from === 'nose' ? 0 : ROOM + deep * 0.4);
        if (from === 'nose') {
          // Bolted under the nose: nothing between you and the ground.
          // Whoever looks down already goes on doing so, however short the line is as yet.
          const below = belly > 0.5 ? 1 : smoothstep(3, 6, down);
          const looks = hangs ? below * Math.max(near, above) : looksIn;
          belly = fresh ? looks : damp(belly, looks, 2.2, dt);
          const b = smoothstep(0, 1, belly);
          rotate3(v, q, { x: 0, y: lerp(-0.35, BELLY.y, b), z: lerp(-4.35, BELLY.z, b) });
          camera.position.set(p.x + v.x + jx * still * 0.012, p.y + v.y + jy * still * 0.012, p.z + v.z);
          camera.quaternion.set(q.x, q.y, q.z, q.w);
          camera.rotateY(-lookX - kx * 0.05);
          camera.rotateX(
            -lookY - lerp(lerp(0.12, 0.42, Math.max(near, above)), hangs ? STRAIGHT : BACK, b) + ky * 0.08,
          );
          camera.rotateX(-nod);
          camera.rotateZ(kx * 0.08 + tilt);
          camera.fov = lerp(62, 70, speedy) * wide(camera.aspect);
        } else {
          const c = CHASE[from];
          // Where the camera thinks it is. With a load, that is somewhere on the line.
          const { lag } = tow;
          const o = { x: p.x - lag.x, y: p.y - lag.y - deep * SLUNG.down, z: p.z - lag.z };
          const laden = smoothstep(1.5, 5, deep);
          const flank = Math.abs(beside.swing) * (1 - beside.over);
          const far = Math.max(c.back, deep * SLUNG[from]);
          const back = far * lerp(1, 1.1, near) * lerp(1, 1.06, speedy) * lerp(1, 0.86, flank);
          const low = parked * (1 - beside.over);
          const up =
            c.up *
            lerp(1, 1.45, near) *
            lerp(1, 0.72, low) *
            lerp(1, 0.6, flank) *
            lerp(1, HIGHER, beside.over);
          // Climbing it is seen from below, and sinking from above. A load takes the room that needs.
          const tip =
            Math.atan2(up, back) +
            above * lerp(0.21, 0.1, laden) -
            slope * lerp(0.4, 0.12, laden) * (1 - above) +
            lookY;
          const facing = yaw + lookX;
          const reach = Math.hypot(back, up);
          const eyeAt = (tip: number, reach: number): Vec3 => ({
            x: o.x - Math.sin(facing) * Math.cos(tip) * reach,
            y: o.y + c.aim * 0.6 + Math.sin(tip) * reach,
            z: o.z + Math.cos(facing) * Math.cos(tip) * reach,
          });
          // Houses do not give way as trees do, so it looks over them.
          houses.step(
            (a, b) => physics.sight(a, b),
            { x: p.x, y: p.y + 0.6, z: p.z },
            tip,
            (t) => eyeAt(t, reach),
            dt,
            fresh,
          );
          const { x, y, z } = eyeAt(tip + houses.rise, reach * houses.reach);
          const need = clear(ground, x, z, y);
          lift = fresh ? need : need > lift ? damp(lift, need, 14, dt) : damp(lift, need, 2.2, dt);
          lift = Math.max(lift, clear(ground, x, z, y + 0.9) > 0 ? need - 0.9 : 0);
          const eye = {
            x: x + jx * still * 0.05 + Math.cos(facing) * kx,
            y: y + lift + jy * still * 0.05 + ky,
            z: z + jx * still * 0.05 + Math.sin(facing) * kx,
          };
          // Aim ahead of the nose. The machine sits just below the middle: there is room to see where it is going, and
          // the tail and the skids stay clear of what is written along the bottom.
          // From the side the whole of it is wanted, tail and all.
          const front = lerp(2.5, 9, speedy) * Math.cos(lookX) * (1 - near * 0.8);
          const lead = lerp(front, -0.9, Math.min(1, Math.abs(beside.swing)));
          const over = lerp(
            lerp(c.aim, -0.4, near) + lerp(-0.7, 0.2, speedy),
            SLUNG.aim - SLUNG.fast * speedy,
            laden,
          );
          const aim = {
            x: o.x + Math.sin(yaw) * lead + beside.gaze.x,
            y: o.y + over,
            z: o.z - Math.cos(yaw) * lead + beside.gaze.z,
          };
          beside.approach(eye, aim, p, (a, b) => ground.top(a, b, p.y));
          // In under the belly. Some of the look stays with whoever stands there, so one sees the machine drift.
          const dive = smoothstep(0, 1, under);
          if (dive > 0) {
            const r = UNDER.back[from] + Math.max(0, read.height - 3);
            const round = facing - flanks * UNDER.round;
            const over = Math.atan2(UNDER.up, r) + lookY;
            const to = {
              x: lerp(p.x - lag.x, feet.x, UNDER.holds),
              y: lerp(p.y - lag.y - UNDER.down, feet.y + UNDER.arms, UNDER.holds),
              z: lerp(p.z - lag.z, feet.z, UNDER.holds),
            };
            const at = {
              x: to.x - Math.sin(round) * Math.cos(over) * r,
              y: to.y + Math.sin(over) * r,
              z: to.z + Math.cos(round) * Math.cos(over) * r,
            };
            at.y = Math.max(at.y, ground.top(at.x, at.z, at.y + 3) + 1.3);
            for (const k of ['x', 'y', 'z'] as const) {
              eye[k] = lerp(eye[k], at[k], dive);
              aim[k] = lerp(aim[k], to[k], dive);
            }
          }
          // Whoever it has walked up to is what the trees give way to, and has the sharpest shadow.
          watched.set(aim.x, aim.y, aim.z, PERSON);
          stage.sharp.lerp(watched, beside.close);
          stage.subject.lerp(watched, beside.close);
          camera.position.set(eye.x, eye.y, eye.z);
          camera.up.set(0, 1, 0);
          camera.lookAt(aim.x, aim.y, aim.z);
          camera.rotateX(-nod);
          camera.rotateZ(-lean * Math.cos(lookX) + kx * 0.06 + tilt);
          const lens = lerp(lerp(c.fov, c.fov + 9, speedy), PORTRAIT, beside.close);
          camera.fov = lerp(lens, UNDER.fov, dive) * wide(camera.aspect);
        }
        camera.updateProjectionMatrix();
        stage.lens.bare = from === 'nose';
        fresh = false;
      },
    };
  },
});

const beneath = (world: World, craft: Entity): Below | undefined => {
  for (const find of world.content(BENEATH).values()) {
    const who = find(world, craft);
    if (who) return who;
  }
  return undefined;
};

const composed = (world: World): Shot | undefined => {
  for (const shot of world.content(SHOTS).values()) {
    const now = shot(world);
    if (now) return now;
  }
  return undefined;
};

/** Tall, narrow windows need a wider lens to show as much of the sides. */
const wide = (aspect: number): number => (aspect >= 1.5 ? 1 : lerp(1.45, 1, clamp((aspect - 0.5) / 1, 0, 1)));
