import type { Vector3 } from 'three';
import { clamp01, damp, dampAngle, smoothstep, vec3 } from '#kernel/index.ts';
import { siteQuat, siteSpot } from '#world/site.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES } from '#features/places/api.ts';
import { windAt } from '#features/weather/api.ts';
import { defineView } from '#view/feature.ts';
import { peopleFor } from '#view/figure.ts';
import { Plume, puffsFor, smoke, type Puff } from '#view/puffs.ts';
import { solidsFor } from '#view/solid.ts';
import { people as spots } from './layout.ts';

export default defineView({
  id: 'larkspur',
  order: 50,
  async create(ctx) {
    const { stage, assets } = ctx;
    const { world } = ctx.sim;
    const [solids, file, people] = await Promise.all([
      solidsFor(stage, assets),
      assets.model('places/larkspur.glb'),
      peopleFor(stage, assets),
    ]);
    const place = world.content(PLACES).get('larkspur')!;
    const base = world.use(Ground).height(place.x, place.z);
    const { root, part } = solids.build(file, { reach: { near: true, mid: true } });
    root.position.copy(siteSpot(place, base));
    root.quaternion.copy(siteQuat(place));
    stage.scene.add(root);

    // The windsock tells the truth: it reads the same wind the helicopter flies in.
    const sock = part('sock');
    sock.rotation.order = 'YXZ';
    const at = siteSpot(place, base + sock.position.y, sock.position.x, sock.position.z);
    const wind = vec3();
    let toward = 0;
    let droop = 1;

    // The camp fire and the generator.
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
    const smokes = [
      plume('smoke-fire', 5, { warm: 1.5, size: 4.5, life: 8, thick: 0.16, colour: [0.42, 0.43, 0.46] }, 700),
      plume(
        'smoke-generator',
        6,
        { warm: 1.1, size: 1.6, life: 2.4, thick: 0.12, colour: [0.2, 0.2, 0.22] },
        160,
      ),
    ];

    // Dagny stands by her radio and keeps an eye on you.
    const dagny = people.person('dagny');
    const post = siteSpot(place, base, spots.dagny.x, spots.dagny.z);
    const desk = place.heading + (spots.dagny.turn * Math.PI) / 180;
    let facing = desk;
    let talking = 0;
    let waving = 0;
    return {
      event(e) {
        if (e.type === 'radio:say' && e.data.who === 'dagny') talking = 5;
        if (e.type === 'flight:liftoff') waving = 3.2;
      },
      frame({ dt, time, world }) {
        windAt(wind, world, at);
        const speed = Math.hypot(wind.x, wind.z);
        toward = dampAngle(toward, Math.atan2(wind.x, -wind.z), 1.6, dt);
        droop = damp(droop, 1.35 * (1 - smoothstep(0.4, 6.5, speed)), 1.8, dt);
        const sway = 0.05 + 0.05 * droop;
        sock.rotation.y = place.heading - toward + sway * Math.sin(time * 1.9) + 0.03 * Math.sin(time * 4.7);
        sock.rotation.x = -droop + 0.04 * Math.sin(time * 3.1);

        for (const q of smokes) q.plume.frame(dt, stage.camera.position.distanceTo(q.at));

        const p = playerCraft(world);
        const craft = p && world.need(p.entity, Body).p;
        const away = craft ? Math.hypot(craft.x - post.x, craft.z - post.z) : Infinity;
        talking = Math.max(0, talking - dt);
        waving = Math.max(0, waving - dt);
        const wind_ = p ? clamp01(p.craft.read.blow) * (1 - smoothstep(9, 21, away)) : 0;
        // She turns from the desk when you are close.
        const watch = craft && away < 90 && (talking <= 0 || waving > 0);
        facing = dampAngle(facing, watch ? Math.atan2(craft.x - post.x, post.z - craft.z) : desk, 2, dt);
        dagny.to(post.x, base, post.z, facing, dt);
        dagny.look = craft && away < 400 ? craft : null;
        dagny.doing.listen = talking > 0 ? 1 : 0;
        dagny.doing.wave = waving > 0 && away < 90 ? 1 : 0;
        dagny.doing.brace = wind_ * 0.6;
        dagny.doing.hips = talking > 0 || waving > 0 || wind_ > 0.3 ? 0 : 1;
        dagny.frame(dt, time);
      },
    };
  },
});
