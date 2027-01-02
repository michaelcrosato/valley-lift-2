import { defineState, type Entity, type Vec3 } from '#kernel/index.ts';
import { toSite } from '#world/site.ts';
import { BRIDGE, ROAD, type Bank } from './bridge.ts';

export { ARMS, BRACKETS, BREAKS, COPING, inBridge, onRoad, ROAD, type Arm, type Bank } from './bridge.ts';

/** Where something in the world is in the bridge's own axes: z runs along the road, and 0 is the middle of the gap. */
export const toBridge = (x: number, z: number): { x: number; z: number } => toSite(BRIDGE, x, z);

/** Which side of the gap something on the road over Six Arch is on, if it is on that. */
export const bankAt = ({ x, y, z }: Readonly<Vec3>): Bank | undefined => {
  const own = toBridge(x, z);
  if (Math.abs(own.x) > BRIDGE.width / 2 + 0.2 || Math.abs(y - ROAD) > 2.5) return undefined;
  const on = BRIDGE.floors.some((f) => own.z >= f.from && own.z <= f.to);
  return on ? (own.z < 0 ? 'hers' : 'far') : undefined;
};

/** One helicopter on its way past the bridge, as far as whoever stands guard there is concerned. */
export interface Passing {
  /** Which side of the bridge it came from: -1 is down the river, 1 is up it. */
  readonly from: number;
  seen: boolean;
  /** It is through. */
  past: boolean;
}
export const Guard = defineState<{ passing: Passing | null }>('narrows.guard', () => ({ passing: null }));

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** The guard on Six Arch knows it is you, by day or in the `dark`. Once each time you come by. */
    'narrows:seen': { craft: Entity; dark: boolean };
    /** You are past, and nobody up there could tell what that was. `under` the bridge, or over it. */
    'narrows:slipped': { craft: Entity; under: boolean };
  }
}
