import { wrapAngle, type World } from '#kernel/index.ts';
import { engage, goTo, HURRY, letGo } from '#features/people/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { Mushrooms, SEARCH, SHE } from './api.ts';
import { DAUGHTER, TOWN } from './outing.ts';

/** So near for holding on to each other, and so far apart for the rest of it, metres. */
const CLOSE = 0.42;
const APART = 1.1;
/** Seconds: how long they hold on, and after which everything has been said, or it has got too late for it. */
const HOLDS = 3.4;
const TALKS = 46;
/** Two turns out of three are Hedda's. */
const TURN = 4.4;

/** A daughter and her mother, beside the stall. */
export const welcome = (world: World): void => {
  const s = world.state(Mushrooms);
  if (!s.back) return;
  const since = world.time - s.back.since;
  const she = engage(world, SHE, SEARCH);
  const her = engage(world, DAUGHTER, SEARCH);
  const place = world.define(PLACES, TOWN);
  const spot = place.spots?.['stall-front'];
  if (!she || !her || !spot || since > TALKS) {
    for (const who of [SHE, DAUGHTER]) letGo(world, who, SEARCH);
    s.back = null;
    return;
  }
  const at = standAt(place, spot);
  const holds = s.back.hugs && (she.hugs === 0 || world.time < she.hugs);
  const off = holds ? CLOSE : APART;
  const waits = goTo(world, her, at, HURRY);
  const comes = goTo(
    world,
    she,
    {
      x: at.x + Math.sin(at.heading) * off,
      z: at.z - Math.cos(at.heading) * off,
      heading: wrapAngle(at.heading + Math.PI),
    },
    1.1,
  );
  if (!waits || !comes) return;
  if (holds) {
    if (she.hugs === 0) she.hugs = her.hugs = world.time + HOLDS;
    return;
  }
  const turn = Math.floor(since / TURN);
  const [talks, hears] = turn % 3 === 2 ? [she, her] : [her, she];
  talks.chats = (turn + 1) * TURN + s.back.since - 0.6;
  hears.chats = 0;
};
