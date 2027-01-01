import type { World } from '#kernel/index.ts';
import { engage, halt, wave } from '#features/people/api.ts';
import { Ferry, type Theirs } from './api.ts';
import type { Boat } from './boat.ts';
import { appear, arrived, BY, LUKA, send, toward } from './crew.ts';
import { THROW } from './oleg.ts';
import { catcher, far, knot, waiter } from './water.ts';

/** He has heard it on his half of a radio, and has been down at the river since breakfast. */

/** From so near one waves, metres. */
const WAVES = 95;
/** Seconds to pull in a wet rope, and to make it fast. */
const PULLS = 3.4;
const TIES = 4.4;

/** Ten times a second. */
export const theirs = (world: World, b: Boat): void => {
  const s = world.state(Ferry);
  const { does, since } = s.theirs;
  const now = (next: Theirs): void => {
    s.theirs = { does: next, since: world.time };
  };
  if (does === 'away' && (s.his.does !== 'aboard' || b.slung.craft === null)) return;
  const p = engage(world, LUKA, BY);
  if (!p) return;
  const at = catcher('teasel');
  const time = world.time - since;
  switch (does) {
    case 'away':
      if (appear(world, p, at)) now('stands');
      return;
    case 'stands': {
      if (s.thrown?.to === 'teasel') {
        halt(p, toward(p, b.body.p));
        if (world.time - s.thrown.since > THROW.flies) now('pulls');
        return;
      }
      const post = s.ends.teasel === null ? at : waiter('teasel');
      if (!arrived(p, post)) {
        send(world, p, post);
        return;
      }
      if (far(p, b.body.p) > WAVES) return;
      p.face = toward(p, b.body.p);
      // Once, when he sees her come round the bend.
      if (p.waves === 0 && s.ends.teasel === null) wave(world, LUKA, 5);
      return;
    }
    case 'pulls':
      p.works ??= { does: 'haul', high: 1.05, until: 0 };
      if (time < PULLS) return;
      p.works = null;
      now('ties');
      return;
    case 'ties': {
      const post = knot('teasel');
      if (!arrived(p, post)) {
        send(world, p, post);
        s.theirs.since = world.time;
        return;
      }
      halt(p, post.heading);
      p.works ??= { does: 'twist', high: 1.35, until: 0 };
      if (time < TIES) return;
      p.works = null;
      s.thrown = null;
      s.ends.teasel = world.time;
      world.emit('ferry:tied', { at: 'teasel' });
      now('stands');
    }
  }
};
