import { clamp01, dampAngle, smoothstep, vec3 } from '#kernel/index.ts';
import { siteQuat, siteSpot } from '#world/site.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES } from '#features/places/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { peopleFor } from '#view/figure.ts';
import { Plume, puffsFor, smoke, type Puff } from '#view/puffs.ts';
import { solidsFor } from '#view/solid.ts';
import { people as spots } from './layout.ts';

export default defineView({
  id: 'sorrel',
  order: 50,
  async create(ctx) {
    const { stage, assets } = ctx;
    const { world } = ctx.sim;
    const [solids, file, people] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/sorrel.glb'),
      peopleFor(stage, assets),
    ]);
    const place = world.content(PLACES).get('sorrel')!;
    const base = world.use(Ground).height(place.x, place.z);
    const { root, part } = solids.build(file, { reach: { near: true, mid: true, far: true } });
    root.position.copy(siteSpot(place, base));
    root.quaternion.copy(siteQuat(place));
    stage.scene.add(root);

    // Kitchen fires, and the signal pot that shows a pilot where to land and which way the wind blows.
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
    const pot = plume(
      'smoke-pot',
      15,
      { warm: 1.7, size: 7.5, life: 10, thick: 0.2, colour: [0.9, 0.24, 0.05] },
      2600,
    );

    // Maren Oake comes out of the clinic to see what you have brought.
    const maren = people.person('maren', 0.96);
    const post = siteSpot(place, base, spots.maren.x, spots.maren.z);
    let facing = place.heading + (spots.maren.turn * Math.PI) / 180;
    let waving = 0;
    return {
      event(e) {
        if (e.type === 'flight:touchdown') waving = 3;
      },
      frame({ dt, time, world }) {
        const eye = stage.camera.position;
        for (const c of chimneys) c.plume.frame(dt, eye.distanceTo(c.at));
        // Somebody lights the pot when a delivery is on its way.
        const due = world.state(Jobs).active?.to === 'sorrel';
        pot.plume.frame(dt, due ? eye.distanceTo(pot.at) : Infinity);

        const p = playerCraft(world);
        const craft = p && world.need(p.entity, Body).p;
        const away = craft ? Math.hypot(craft.x - post.x, craft.z - post.z) : Infinity;
        maren.root.visible = away < 500;
        if (!maren.root.visible || !p || !craft) return;
        waving = Math.max(0, waving - dt);
        const blown = clamp01(p.craft.read.blow) * (1 - smoothstep(9, 21, away));
        facing = dampAngle(facing, Math.atan2(craft.x - post.x, post.z - craft.z), 2, dt);
        maren.to(post.x, world.use(Ground).height(post.x, post.z), post.z, facing, dt);
        maren.look = craft;
        maren.doing.wave = waving > 0 || (away > 25 && away < 160 && !p.craft.read.landed) ? 1 : 0;
        maren.doing.brace = blown * 0.7;
        maren.doing.folded = maren.doing.wave > 0 || blown > 0.3 ? 0 : 1;
        maren.frame(dt, time);
      },
    };
  },
});
