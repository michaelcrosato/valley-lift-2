import { quatToHeading, smoothstep, wrapAngle, type Entity, type World } from '#kernel/index.ts';
import type { Look } from '#features/hook/api.ts';
import { Person } from '#features/people/api.ts';
import { Body, type BodyData } from '#features/physics/api.ts';
import { Ferry } from './api.ts';
import { ACROSS, BANKS, moored, own, side, type Bank } from './water.ts';

/**
 * How far a ramp comes down when it lies on a bank, radians, and how near she is when it starts and when it is down. It
 * turns about the sill of her end, as assets/places/ferry.py has it.
 */
const RAMP = { down: 1.92, starts: 1.5, lies: 0.3 } as const;

/** How far down the ramp is that lies on a bank, from 0 to 1. */
export const lowered = ({ p, q }: BodyData, bank: Bank): number => {
  if (Math.abs(wrapAngle(quatToHeading(q) - ACROSS)) > 0.2) return 0;
  const [at, spot] = [own(p), own(moored(bank))];
  return smoothstep(RAMP.starts, RAMP.lies, Math.hypot(at.x - spot.x, at.z - spot.z));
};

/** What of her moves, and what comes and goes. */
export const look = (world: World, e: Entity): Look => {
  const s = world.hasState(Ferry) ? world.state(Ferry) : undefined;
  const body = world.get(e, Body);
  if (s?.hull !== e || !body) return {};
  // Her bow is the end that looks at Teasel.
  const [bow, stern] = BANKS.map((bank) => side(bank) * RAMP.down * lowered(body, bank));
  const { does } = s.his;
  const brought = s.up === null && ['aboard', 'throws', 'hauls', 'holds'].includes(does);
  let bails = false;
  for (const [, p] of world.query(Person)) bails ||= p.deck?.on === e && p.works?.does === 'bail';
  return {
    line: s.up === null,
    parts: {
      'ferry-bow': { turn: bow! },
      'ferry-stern': { turn: stern! },
      'ferry-bridle': { shown: s.up === null },
      'ferry-coil': { shown: brought && s.ends.sorrel === null && s.thrown?.to !== 'sorrel' },
      'ferry-bucket': { shown: !bails },
      'ferry-stone': { shown: s.stone === null },
    },
  };
};
