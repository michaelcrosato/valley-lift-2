import { Mesh, Vector2, type BufferGeometry } from 'three';
import { damp, dampAngle, headingToQuat, smoothstep, TAU, vec3 } from '#kernel/index.ts';
import { ROAD } from '#world/layout.ts';
import { windAt } from '#features/weather/api.ts';
import { deckOf } from '#view/deck.ts';
import { defineView } from '#view/feature.ts';
import { Plume, puffsFor, smoke } from '#view/puffs.ts';
import { solidsFor } from '#view/solid.ts';
import { BRIDGE } from './bridge.ts';

export default defineView({
  id: 'narrows',
  order: 50,
  async create(ctx) {
    const { stage, assets } = ctx;
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/bridge.glb')]);
    const waves = { value: new Vector2(0, 1) };
    const { root, part } = solids.build(file, {
      reach: { near: true, mid: true, far: true },
      only: ['bridge', 'flag', 'smoke-soup'],
      uniforms: { uFlag: waves },
    });
    root.position.set(BRIDGE.x, 0, BRIDGE.z);
    root.quaternion.copy(headingToQuat(BRIDGE.heading));
    root.updateMatrixWorld();
    stage.scene.add(root);
    const road = file.scene.getObjectByName('road');
    if (road instanceof Mesh)
      stage.scene.add(deckOf(stage, road.geometry as BufferGeometry, root.matrixWorld, ROAD));

    // Ylva's soup.
    const pot = root.localToWorld(part('smoke-soup').position.clone());
    const air = vec3();
    const o = { warm: 1.1, size: 2.2, life: 5, thick: 0.12, colour: [0.62, 0.62, 0.64] } as const;
    const plume = new Plume(puffsFor(stage), {
      rate: 4,
      life: o.life,
      reach: 500,
      make: (chance) => smoke(chance, pot, windAt(air, ctx.sim.world, pot), o),
    });

    // The Front's flag flies in the wind of the gorge, and stands on end under a helicopter.
    const flag = part('flag');
    const top = root.localToWorld(flag.position.clone());
    const wind = vec3();
    const blast = { x: 0, z: 0 };
    let toward = 0;
    let live = 1;
    return {
      frame({ dt, world }) {
        plume.frame(dt, stage.camera.position.distanceTo(pot));
        if (stage.camera.position.distanceTo(top) > 900) return;
        windAt(wind, world, top);
        stage.wash(blast, top.x, top.y, top.z);
        const x = wind.x + blast.x;
        const z = wind.z + blast.z;
        const speed = Math.hypot(x, z);
        toward = dampAngle(toward, Math.atan2(x, -z), 2.4, dt);
        live = damp(live, smoothstep(0.8, 6, speed), 1.6, dt);
        // Waves run out along it at more than half the speed of the wind. They are counted on, or they would jump when
        // it changes.
        waves.value.set((waves.value.x + dt * (2 + 1.75 * speed)) % (10 * TAU), live);
        flag.rotation.y = BRIDGE.heading - toward;
      },
    };
  },
});
