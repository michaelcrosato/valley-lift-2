import { clamp01, dampAngle, smoothstep } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, placeQuat, placeSpot } from '#features/places/api.ts';
import { defineView } from '#view/feature.ts';
import { peopleFor } from '#view/figure.ts';
import { solidsFor } from '#view/solid.ts';
import { people as spots } from './layout.ts';

export default defineView({
  id: 'fennick',
  order: 50,
  async create({ stage, assets, sim: { world } }) {
    const [solids, file, people] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/fennick.glb'),
      peopleFor(stage, assets),
    ]);
    const place = world.content(PLACES).get('fennick')!;
    const base = world.use(Ground).height(place.x, place.z);
    const { root } = solids.build(file, { reach: { near: true, mid: true, far: true } });
    root.position.copy(placeSpot(place, base));
    root.quaternion.copy(placeQuat(place));
    stage.scene.add(root);

    // Maren Oake comes out of the clinic to see what you have brought.
    const maren = people.person('maren', 0.96);
    const post = placeSpot(place, base, spots.maren.x, spots.maren.z);
    let facing = place.heading + (spots.maren.turn * Math.PI) / 180;
    let waving = 0;
    return {
      event(e) {
        if (e.type === 'flight:touchdown') waving = 3;
      },
      frame({ dt, time, world }) {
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
