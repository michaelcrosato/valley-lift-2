import { Euler, Group, Matrix4, Quaternion, Vector3, type InstancedMesh, type Object3D } from 'three';
import { noise1, quat, unrotate3, vec3, type World } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { findPerson } from '#features/people/api.ts';
import { between, Body } from '#features/physics/api.ts';
import { PLACES } from '#features/places/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { solidsFor } from '#view/solid.ts';
import { Market, pilesOn, SHE, tableAt, TOWN, WARES, type Ware } from './api.ts';
import { POLE, poles, TABLE } from './stalls.ts';
import { spilled, SPILLS, TIN } from './view/spill.ts';
import { KNOT, PIECES, screenAt, washAt, Wool } from './view/wool.ts';

/** Metres from which nobody makes out a table any more, and a piece of wool. */
const SEEN = 420;
const CLOSE = 24;
/** Where the three piles of a ware are on its table, and which one goes first. */
const PILES = [-0.5, 0, 0.5] as const;
const GOES = [2, 0, 1] as const;
/** How long a string of flags is in its model, metres. Between two poles it is pulled to what it has to be. */
const STRING = 9.2;
/** How far the flags swing out in a wind, radians for each m/s across them, and at the most. */
const SWINGS = { each: 0.075, most: 1.2 } as const;
const ONE = new Vector3(1, 1, 1);
/** Three threads of it. One would hardly be seen from the seat. */
const THICK = new Vector3(1.5, 1, 1.5);
const UP = new Vector3(0, 1, 0);

interface Stall {
  readonly root: Group;
  readonly piles: readonly Object3D[];
  readonly stone: Object3D;
  /** What the wind has thrown off it. */
  readonly spill: InstancedMesh;
  /** When the wind did, and whether somebody was looking until then. */
  blown: number | undefined;
  saw: boolean;
}

/** Four tables and what is on them, a line of flags behind them, and a piece of blue wool that tells you how you fly. */
export default defineView({
  id: 'market',
  // After the helicopter, so that the wool is where the windscreen is.
  order: 66,
  async create({ stage, assets }) {
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/market.glb')]);
    const reach = { near: true, mid: true } as const;
    const one = (only: string): Object3D => solids.build(file, { reach, only: [only] }).root;

    const market = new Group();
    const stall = (ware: Ware): Stall => {
      const root = new Group();
      root.add(one('trestle'), one(`runner-${ware}`));
      const piles = PILES.map((x, i) => {
        const o = one(`${ware}-${String(i + 1)}`);
        o.position.set(x, TABLE.high + 0.006, 0);
        root.add(o);
        return o;
      });
      const stone = one('stone');
      stone.position.set(0.14, TABLE.high + 0.004, -0.05);
      stone.rotation.y = WARES.indexOf(ware) * 1.3;
      root.add(stone);
      const spill = solids.many(file, `${ware}-one`, SPILLS[ware], { reach });
      spill.count = 0;
      stage.scene.add(spill);
      market.add(root);
      return { root, piles, stone, spill, blown: undefined, saw: false };
    };
    const stalls: Readonly<Record<Ware, Stall>> = {
      peaches: stall('peaches'),
      carved: stall('carved'),
      cloth: stall('cloth'),
      cheese: stall('cheese'),
    };
    const box = one('cash');
    box.position.set(-0.84, TABLE.high + 0.002, 0.13);
    box.rotation.y = 0.3;
    stalls.peaches.root.add(box);

    const posts = [one('post'), one('post'), one('post')];
    const flags = [one('flags-1'), one('flags-2')];
    market.add(...posts, ...flags);

    const threads = solids.many(file, 'yarn', PIECES, { reach: { near: true } });
    const plaster = one('plaster');
    stage.scene.add(market, threads, plaster);
    let wool: Wool | undefined;

    const [p, q] = [vec3(), quat()];
    const [wind, wash, air, down] = [vec3(), vec3(), vec3(), vec3()];
    const [body, own] = [new Matrix4(), new Matrix4()];
    const [at, turn, way, lies] = [new Vector3(), new Quaternion(), new Vector3(), new Euler(0, 0, 0, 'YXZ')];
    let placed = false;

    /** Tables and poles stay where they are. */
    const place = (world: World): void => {
      placed = true;
      const ground = world.use(Ground);
      for (const ware of WARES) {
        const { x, z, heading } = tableAt(world, ware);
        stalls[ware].root.position.set(x, ground.height(x, z), z);
        stalls[ware].root.rotation.y = -heading;
      }
      const ends = poles(world).map(({ x, z }) => new Vector3(x, ground.height(x, z), z));
      for (const [i, o] of posts.entries()) o.position.copy(ends[i]!);
      for (const [i, o] of flags.entries()) {
        const [a, b] = [ends[i]!, ends[i + 1]!];
        o.position.copy(a).add(b).multiplyScalar(0.5);
        o.position.y += POLE.high;
        way.copy(b).sub(a);
        o.scale.x = way.length() / STRING;
        o.rotation.set(0, Math.atan2(-way.z, way.x), Math.asin(way.y / way.length()), 'YZX');
      }
    };

    const swings = (world: World, time: number): void => {
      for (const [i, o] of flags.entries()) {
        windAt(wind, world, o.position);
        stage.wash(wash, o.position.x, o.position.y, o.position.z);
        wind.x += wash.x;
        wind.z += wash.z;
        // What goes across the string lifts them. What goes along it only makes them nod.
        const h = o.rotation.y;
        const across = wind.x * Math.sin(h) + wind.z * Math.cos(h);
        const gusts = noise1(time * 1.7 + i * 9) * (0.05 + 0.03 * Math.hypot(wind.x, wind.z));
        o.rotation.x = Math.max(-SWINGS.most, Math.min(SWINGS.most, -across * SWINGS.each)) + gusts;
      }
    };

    const spills = (world: World, ware: Ware, s: Stall): void => {
      const since = world.time - (s.blown ?? 0);
      s.spill.count = SPILLS[ware];
      for (let i = 0; i < SPILLS[ware]; i++) {
        const o = spilled(world, ware, i, since);
        turn.setFromEuler(lies.set(0, -o.turn, 0));
        if (ware === 'peaches') {
          // It lies along z, and rolls along x. So x is the way it goes.
          turn.setFromEuler(lies.set(0, -o.turn + Math.PI / 2, 0));
          own.makeTranslation(0, TIN, 0);
          own.multiply(body.makeRotationZ(-o.over)).multiply(body.makeTranslation(0, -TIN, 0));
        } else own.makeRotationX(o.over);
        body.compose(at.set(o.x, o.y, o.z), turn, ONE);
        own.premultiply(body);
        s.spill.setMatrixAt(i, own);
      }
      s.spill.instanceMatrix.needsUpdate = true;
    };

    /** In the wind of its own flight, and under the rotor while it stands in the air. */
    const blows = (world: World, dt: number, alpha: number): void => {
      const you = world.state(Market).wool === 'tied' ? playerCraft(world) : undefined;
      const eye = stage.camera.position;
      threads.visible = plaster.visible = false;
      if (!you || you.craft.wrecked) {
        wool = undefined;
        return;
      }
      const b = world.need(you.entity, Body);
      between(b, alpha, p, q);
      if (Math.hypot(eye.x - p.x, eye.y - p.y, eye.z - p.z) > CLOSE) return;
      windAt(wind, world, p);
      wind.x -= b.v.x;
      wind.y -= b.v.y;
      wind.z -= b.v.z;
      unrotate3(air, q, wind);
      air.y -= washAt(you.craft.read.rotor, you.craft.read.airspeed);
      unrotate3(down, q, vec3(0, -1, 0));
      wool ??= new Wool();
      wool.frame(dt, air, down);

      body.compose(at.copy(p), turn.copy(q), ONE);
      for (let i = 0; i < PIECES; i++) {
        const [from, to] = [wool.points[i]!, wool.points[i + 1]!];
        way.set(to.x - from.x, to.y - from.y, to.z - from.z).normalize();
        own.compose(at.copy(from), turn.setFromUnitVectors(UP, way), THICK).premultiply(body);
        threads.setMatrixAt(i, own);
      }
      threads.instanceMatrix.needsUpdate = true;
      const { x, y } = KNOT;
      const steep = Math.atan2(screenAt(x, y + 0.01) - screenAt(x, y - 0.01), 0.02);
      turn.setFromEuler(lies.set(steep, 0, 0));
      own.compose(at.set(x, y, screenAt(x, y) - 0.0075), turn, ONE).premultiply(body);
      own.decompose(plaster.position, plaster.quaternion, plaster.scale);
      threads.visible = plaster.visible = true;
    };

    return {
      frame({ world, dt, time, alpha }) {
        blows(world, dt, alpha);
        const s = world.state(Market);
        const town = world.define(PLACES, TOWN);
        const eye = stage.camera.position;
        market.visible = s.out && Math.hypot(eye.x - town.x, eye.z - town.z) < SEEN;
        if (market.visible) {
          if (!placed) place(world);
          swings(world, time);
          const she = findPerson(world, SHE);
          const hers = tableAt(world, 'peaches');
          box.visible =
            s.stands.peaches !== undefined && !!she && Math.hypot(she.x - hers.x, she.z - hers.z) < 2.5;
        }
        for (const ware of WARES) {
          const o = stalls[ware];
          const left = pilesOn(world, ware);
          for (const [i, pile] of o.piles.entries()) pile.visible = GOES.indexOf(i as 0 | 1 | 2) >= 3 - left;
          o.stone.visible = left === 0;
          const blown = s.blown.includes(ware);
          // Whoever comes later finds it lying there.
          if (blown) o.blown ??= o.saw ? world.time : world.time - 60;
          else Object.assign(o, { blown: undefined, saw: market.visible });
          if (blown && market.visible) spills(world, ware, o);
          else o.spill.count = 0;
        }
      },
      reset() {
        wool = undefined;
        placed = false;
        for (const ware of WARES) Object.assign(stalls[ware], { blown: undefined, saw: false });
      },
    };
  },
});
