import { signal } from '@preact/signals';
import { Fragment } from 'preact';
import type { World } from '#kernel/index.ts';
import { isDark } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { workingOn } from '#features/jobs/api.ts';
import { LANDMARKS } from '#features/landmarks/api.ts';
import { unlit } from '#features/lights/api.ts';
import { beside } from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { pieces } from '#text/text.ts';
import { defineUi } from '#ui/feature.ts';
import { Glyph } from '#ui/glyph.tsx';
import { beyond } from './way.ts';

/** Metres before the bridge at which there is still time to switch them off, and behind it where nobody sees them. */
const SOON = 1050;
const SAFE = 560;
/** Seconds you are told that you may have them back. */
const STAYS = 6;

type Hint = 'casper.hint' | 'casper.hint.on' | undefined;

const flying = workingOn('casper.home', 'fly');
const along = beside('casper');
const through = beyond(0);
const safe = beyond(SAFE);

/** Which button it is, for as long as somebody on the bridge could still see you, and again when nobody can. */
export default defineUi({
  id: 'casper',
  order: 61,
  create() {
    const hint = signal<Hint>(undefined);
    let left = STAYS;
    const wanted = (world: World, dt: number): Hint => {
      const you = playerAt(world);
      const craft = playerCraft(world);
      const bridge = world.content(LANDMARKS).get('six-arch');
      if (
        !you ||
        !bridge ||
        craft?.craft.wrecked !== false ||
        !flying(world) ||
        !along(world) ||
        !isDark(world)
      ) {
        left = STAYS;
        return undefined;
      }
      const dark = unlit(world, craft.entity);
      if (!through(world))
        return !dark && Math.hypot(bridge.x - you.x, bridge.z - you.z) < SOON ? 'casper.hint' : undefined;
      if (!dark || !safe(world) || left <= 0) return undefined;
      left -= dt;
      return 'casper.hint.on';
    };
    return {
      slots: {
        hints: () =>
          hint.value ? (
            <div class="hint" role="status">
              {pieces(hint.value, { lamp: <Glyph name="lamp" /> }).map((p, i) => (
                <Fragment key={i}>{p}</Fragment>
              ))}
            </div>
          ) : null,
      },
      frame({ dt, world }) {
        hint.value = wanted(world, dt);
      },
      reset() {
        hint.value = undefined;
        left = STAYS;
      },
    };
  },
});
