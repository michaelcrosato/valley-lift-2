import { clamp01, type Entity, type World } from '#kernel/index.ts';
import { BEARS, Hold, trembles, type Crate } from '#features/cargo/api.ts';
import { playerCraft, type CraftData } from '#features/flight/api.ts';
import { Butter, stuffOf, TROUGH } from './api.ts';

/** Seconds of the worst of it from cream to butter. */
const TAKES = 70;
/** With less than that, 0 to 1, nobody would say that anything happens in there. */
const SOME = 0.12;
/** A knock that gets past a lid with four nails, m/s² of the floor. Nobody gives it one who only flies at the wrong speed. */
const KNOCK = 3.3;
/** How much goes each time, seconds from one time to the next, and what stays in there whatever one does. */
const GOES = 0.02;
const EVERY = 3;
const STAYS = 0.4;

/** What shaking does to cream. The helicopter that everybody tries not to fly like that is just right for it. */
export const churns = (read: CraftData['read']): number => clamp01((trembles(read) - BEARS) / (1 - BEARS));

/** The trough, if it is in the helicopter that you fly. */
export const troughOf = (
  world: World,
): { readonly entity: Entity; readonly craft: CraftData; readonly crate: Crate } | undefined => {
  const you = playerCraft(world);
  const crate = you && world.get(you.entity, Hold)?.crates.find((c) => c.kind === TROUGH);
  return crate && { ...you, crate };
};

export const churn = (world: World, dt: number): void => {
  const s = world.state(Butter);
  const has = troughOf(world);
  if (!has) return;
  const { read } = has.craft;
  const before = stuffOf(s.churned);
  if (before === 'butter') return;
  const much = churns(read);
  s.idle = read.landed || much > SOME ? 0 : s.idle + dt;
  s.dry += dt;
  if (before === 'cream' && s.dry > EVERY && Math.hypot(read.bump, read.sway) > KNOCK) {
    s.dry = 0;
    has.crate.condition = Math.max(STAYS, has.crate.condition - GOES);
    world.emit('butter:spilt', { left: has.crate.condition });
  }
  s.churned = clamp01(s.churned + (much * dt) / TAKES);
  const stuff = stuffOf(s.churned);
  if (stuff !== before) world.emit('butter:turned', { stuff });
};
