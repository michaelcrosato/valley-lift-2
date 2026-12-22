import { headingToQuat } from '#kernel/index.ts';
import { defineView } from '#view/feature.ts';
import { solidsFor } from '#view/solid.ts';
import { BRIDGE } from './bridge.ts';

export default defineView({
  id: 'narrows',
  order: 50,
  async create({ stage, assets }) {
    const [solids, file] = await Promise.all([solidsFor(stage, assets), assets.model('places/bridge.glb')]);
    const { root } = solids.build(file, { reach: { near: true, mid: true, far: true } });
    root.position.set(BRIDGE.x, 0, BRIDGE.z);
    root.quaternion.copy(headingToQuat(BRIDGE.heading));
    stage.scene.add(root);
    return {};
  },
});
