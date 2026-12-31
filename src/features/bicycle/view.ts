import { BufferAttribute, BufferGeometry, Group, Mesh, Quaternion, Vector3 } from 'three';
import {
  clamp,
  damp,
  lerp,
  quat,
  quatToHeading,
  rotate3,
  TICK,
  vec3,
  wrapAngle,
  type World,
} from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { findPerson } from '#features/people/api.ts';
import { between, Body } from '#features/physics/api.ts';
import { playerAt } from '#features/places/api.ts';
import { defineView } from '#view/feature.ts';
import { solidsFor } from '#view/solid.ts';
import { Bicycle } from './api.ts';
import { lifted, newPose, poseOf, tied, type Bearers } from './pose.ts';
import type { P, Shape } from './view/mesh.ts';
import { HEAD, HINGE, HUBS, shapes, WHEEL } from './view/shape.ts';
import { HE } from './work.ts';

/** Metres from which nobody makes out a bicycle any more, and from which its spokes are too thin to see. */
const SEEN = 300;
const FINE = 16;
/** It leans on its stand, and its front wheel falls to that side. */
const LEANS = 0.07;
const FALLS = 0.3;
/** The stand, folded up. */
const FOLDED = -1.42;

const p = vec3();
const q = quat();
const ahead = vec3();
const step = vec3();
const axis = new Vector3(0, HEAD.high[1] - HEAD.low[1], HEAD.high[2] - HEAD.low[2]).normalize();
const turned = new Quaternion();

/** The bicycle that Casper has built for his sister. */
export default defineView({
  id: 'bicycle',
  order: 64,
  async create({ stage, assets }) {
    const solids = await solidsFor(stage, assets);
    const [solid, shadow] = [solids.material(), solids.shadow()];
    const all = shapes();
    const meshes = new Map<keyof typeof all, BufferGeometry>();
    const geometry = (name: keyof typeof all): BufferGeometry => {
      const old = meshes.get(name);
      if (old) return old;
      const from: Shape = all[name];
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(from.position, 3));
      g.setAttribute('normal', new BufferAttribute(from.normal, 3));
      g.setAttribute('uv', new BufferAttribute(from.uv, 2));
      g.setAttribute('color', new BufferAttribute(from.color, 4));
      g.setAttribute('_surf', new BufferAttribute(from.surf, 4));
      g.setIndex(new BufferAttribute(from.index, 1));
      meshes.set(name, g);
      return g;
    };
    /** A part of it. `at` is where its own middle is, from the middle of what it hangs on. */
    const part = (name: keyof typeof all, on: Group, at: P = [0, 0, 0], casts = true): Mesh => {
      const mesh = new Mesh(geometry(name), solid);
      mesh.position.set(...at);
      if (casts) stage.cast(new Mesh(mesh.geometry, shadow), mesh, { near: true, mid: true });
      on.add(mesh);
      return mesh;
    };

    const root = new Group();
    const whole = new Group();
    const steer = new Group();
    const bar = new Group();
    const wheels = [new Group(), new Group()] as const;
    const { low } = HEAD;
    const down: P = [-low[0], -low[1], -low[2]];
    root.visible = false;
    root.add(whole);
    whole.add(steer, wheels[1]);
    steer.position.set(...low);
    steer.add(bar, wheels[0]);
    part('frame', whole);
    part('fork', steer, down);
    part('bar', bar, down);
    const stand = part('stand', whole, HINGE, false);
    const tape = part('tape', whole, [0, 0, 0], false);
    wheels[0].position.set(HUBS.front[0] - low[0], HUBS.front[1] - low[1], HUBS.front[2] - low[2]);
    wheels[1].position.set(...HUBS.back);
    part('front', wheels[0]);
    part('back', wheels[1]);
    const spokes = wheels.map((w) => part('spokes', w, [0, 0, 0], false));
    const straps = (['first', 'second'] as const).map((name) => part(name, root, [0, 0, 0], false));
    stage.scene.add(root);

    const pose = newPose();
    /** Where it was in the picture before. */
    let was: { x: number; y: number; z: number } | undefined;
    let [leans, falls, folds] = [LEANS, FALLS, 0];
    /** How fast the wheel behind goes round, radians a second. */
    let spins = 0;

    const bearers = (world: World, alpha: number): Bearers => {
      const he = findPerson(world, HE);
      const you = playerAt(world);
      const craft = you && world.get(you.entity, Body);
      if (craft) between(craft, alpha, p, q);
      let who: Bearers['who'];
      if (he) {
        const [x, z] = [lerp(he.x0, he.x, alpha), lerp(he.z0, he.z, alpha)];
        who = { x, y: he.y ?? world.use(Ground).height(x, z), z, heading: he.heading };
      }
      return { ...(who && { who }), ...(craft && { craft: { p, q } }) };
    };

    return {
      reset() {
        was = undefined;
      },
      frame({ dt, alpha, world }) {
        const s = world.state(Bicycle);
        const at = poseOf(pose, s, world.time - (1 - alpha) * TICK, bearers(world, alpha));
        const eye = stage.camera.position;
        const away = at ? Math.hypot(eye.x - at.p.x, eye.y - at.p.y, eye.z - at.p.z) : Infinity;
        root.visible = away < SEEN;
        if (!at || !root.visible) {
          was = undefined;
          return;
        }
        root.position.set(at.p.x, at.p.y, at.p.z);
        const heading = quatToHeading(at.q);
        const before = quatToHeading(root.quaternion);
        root.quaternion.set(at.q.x, at.q.y, at.q.z, at.q.w);

        const stands = s.at === 'stands' || s.at === 'down';
        const first = !was;
        const ease = (from: number, to: number, pace: number): number =>
          first ? to : damp(from, to, pace, dt);
        leans = ease(leans, stands ? LEANS : 0, 7);
        folds = ease(folds, stands ? 0 : FOLDED, 6);

        // Its wheels go round as far as it goes, whichever way it is pushed.
        rotate3(ahead, at.q, { x: 0, y: 0, z: -1 });
        Object.assign(
          step,
          was ? { x: at.p.x - was.x, y: at.p.y - was.y, z: at.p.z - was.z } : { x: 0, y: 0, z: 0 },
        );
        const gone = step.x * ahead.x + step.y * ahead.y + step.z * ahead.z;
        const rolls = s.at === 'rolls' && Math.abs(gone) < 1;
        const curve = rolls && dt > 0 ? wrapAngle(heading - before) / Math.max(0.02, Math.abs(gone)) : 0;
        falls = ease(falls, stands ? FALLS : clamp(-curve, -0.5, 0.5), 5);
        // In the air nothing holds the one behind, and the wind gets hold of its spokes.
        const wind = s.at === 'aboard' && dt > 0 && !first ? clamp(gone / dt, 0, 60) * 0.22 : 0;
        spins = damp(spins, wind, wind > spins ? 0.4 : 0.9, dt);
        const turns = rolls ? gone / WHEEL : 0;
        wheels[0].rotation.x -= turns;
        wheels[1].rotation.x -= turns + spins * dt;
        was = { ...at.p };

        whole.rotation.z = leans;
        stand.rotation.x = folds;
        steer.quaternion.copy(turned.setFromAxisAngle(axis, falls));
        // Next to a helicopter there is no room for a bar that sticks out. Its grips point away from the hull.
        const aside = s.at === 'over' ? 1 - lifted(s, world.time) : lifted(s, world.time);
        bar.quaternion.copy(turned.setFromAxisAngle(axis, aside * -1.4));
        tape.visible = s.lost > 0;
        for (const x of spokes) x.visible = away < FINE;
        tied(s, world.time).forEach((on, i) => {
          straps[i]!.visible = on;
        });
      },
    };
  },
});
