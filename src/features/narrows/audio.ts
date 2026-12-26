import { defineAudio } from '#audio/feature.ts';
import { Rush, whoosh } from '#audio/rush.ts';
import { BRIDGE, inBridge } from './bridge.ts';

const PILLARS = BRIDGE.piers.map((p) => ({
  ...inBridge(0, p.z),
  top: p.top ?? BRIDGE.deck,
  wide: BRIDGE.pier / 2,
}));

/** Two thousand tons of stone, going past on both sides. */
export default defineAudio({
  id: 'narrows',
  sounds: { whoosh: () => whoosh(521) },
  create({ mix, sound }) {
    const rush = new Rush(mix, sound('whoosh'), { gain: 2.6, pitch: 0.5, reach: 40 });
    return {
      frame({ dt }) {
        if (dt > 0) rush.frame(dt, () => PILLARS);
      },
      reset: () => rush.reset(),
    };
  },
});
