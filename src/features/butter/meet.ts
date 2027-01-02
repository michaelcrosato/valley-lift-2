import { TAU, type World } from '#kernel/index.ts';
import { depot, type Crate } from '#features/cargo/api.ts';
import { Ground } from '#features/ground/api.ts';
import { engage, goTo, HANGS, HURRY, letGo, reachTo, WALK, type PersonData } from '#features/people/api.ts';
import { PLACES, standAt, type Spot } from '#features/places/api.ts';
import { ANSWERS, Butter, BY, dishOf, OPENS, STEPS, TALKS, TO, TROUGH, type Meeting } from './api.ts';

/** Where they stop when they see how tall the other one is, in the green's own axes, and how much nearer for a hand. */
const ACROSS = { z: 0.6, answers: -11.65, talks: -10.35, nearer: 0.22 } as const;
/** Round the trough: the one with the hammer on one side of it, and two who want to see on the other, metres from it. */
const BESIDE = { opens: 0.98, looks: 1.02, apart: 0.46 } as const;
/** How high the lid is, and the blows that it takes from below to get four nails out. */
const LID = 0.5;
const NAILS = 5;
/** Seconds: how long each part lasts, and after which it goes on without whoever is not there. */
const LASTS = { words: 13.5, hands: 12.5, looks: 13, parts: 9.5, waves: 2.2 } as const;
const PATIENCE = 45;
/** A handshake that nobody knows how to end: so high, so far up and down, so often a second. */
const SHAKE = { high: 0.79, far: 0.055, often: 1.05, ends: 0.8 } as const;

/** The trough on their green. */
const troughIn = (world: World, id: number): Crate | undefined => depot(world, TO).find((c) => c.id === id);

const between = (a: PersonData, b: PersonData): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Two girls meet, or `alone` he sees what has become of the cream this time. */
export const begin = (world: World, crate: Crate, alone = false): void => {
  const s = world.state(Butter);
  const step = alone ? 'opens' : 'comes';
  s.meet = { step, since: world.time, blows: 0, crate: crate.id, ...(alone && { alone }) };
  // Nobody clears it away while three people stand round it.
  crate.kept = true;
  world.emit('butter:meets', { step });
};
/** Whatever it was, it is over. */
export const stop = (world: World): void => {
  world.state(Butter).meet = null;
  for (const who of [ANSWERS, OPENS]) letGo(world, who, BY);
  for (const c of depot(world, TO)) if (c.kind === TROUGH) delete c.kept;
};

/** Where the lid is that he has his hammer under. */
export const lidOf = (world: World): { readonly x: number; readonly z: number } | undefined => {
  const at = troughIn(world, world.state(Butter).meet?.crate ?? -1)?.at;
  return at && 'x' in at ? at : undefined;
};

const next = (world: World, m: Meeting): void => {
  const step = STEPS[STEPS.indexOf(m.step) + 1];
  if (!step || (m.alone && m.step === 'looks')) {
    if (!m.alone) world.state(Butter).met = world.time;
    stop(world);
    return;
  }
  m.step = step;
  m.since = world.time;
  world.emit('butter:meets', { step });
};

/** His part: he goes round it with a hammer, and then somebody has to taste it. */
const open = (world: World, m: Meeting, he: PersonData | undefined): void => {
  const place = world.define(PLACES, TO);
  const crate = troughIn(world, m.crate);
  if (!crate || !('x' in crate.at)) {
    next(world, m);
    return;
  }
  // He has to put the cart back first.
  if (!he) return;
  const { x, z } = crate.at;
  const stands = {
    x: x + Math.sin(place.heading) * BESIDE.opens,
    z: z - Math.cos(place.heading) * BESIDE.opens,
    heading: place.heading + Math.PI,
  };
  he.looks = null;
  if (m.step === 'looks') {
    he.works ??= { does: 'dip', high: LID, until: Infinity };
    return;
  }
  if (!goTo(world, he, stands, WALK)) {
    he.hammer = 'carried';
    return;
  }
  const { time } = world;
  if (typeof he.hammer !== 'object' || !he.hammer) {
    he.hammer = { high: LID, next: time + 1.1 };
    return;
  }
  if (time < he.hammer.next) return;
  m.blows++;
  const y = world.use(Ground).height(x, z) + LID;
  world.emit('butter:blow', { x, y, z });
  if (m.blows < NAILS) {
    he.hammer = { high: LID, next: time + 0.62 + 0.35 * world.rng('butter').next() };
    return;
  }
  he.hammer = null;
  const s = world.state(Butter);
  const dish = dishOf(s.churned);
  if (dish === 'butter') s.made++;
  crate.look = `${TROUGH}-${dish}`;
  world.emit('butter:opened', { dish });
  next(world, m);
};

/** Every tick while it goes on, because their hands move. */
export const meeting = (world: World): void => {
  const m = world.state(Butter).meet;
  if (!m) return;
  const place = world.define(PLACES, TO);
  if (m.step === 'opens' || m.step === 'looks') open(world, m, engage(world, OPENS, BY));
  const since = world.time - m.since;
  // Whatever keeps one of them, the others do not stand there until evening.
  if (since > (m.step === 'looks' ? LASTS.looks : 2 * PATIENCE)) {
    next(world, m);
    return;
  }
  if (m.alone) return;
  const she = engage(world, ANSWERS, BY);
  const guest = engage(world, TALKS, BY);
  if (!she || !guest || guest.aboard) return;
  const spot = (x: number, turn: number): Spot => ({ x, z: ACROSS.z, turn });
  const near = m.step === 'hands' ? ACROSS.nearer : 0;
  if (between(she, guest) < 9) {
    she.looks = guest.who;
    guest.looks = she.who;
  }
  switch (m.step) {
    case 'comes':
    case 'words':
    case 'hands': {
      const there = [
        goTo(world, she, standAt(place, spot(ACROSS.answers + near, 90)), WALK * 0.85),
        goTo(world, guest, standAt(place, spot(ACROSS.talks - near, -90)), HURRY * 0.6),
      ].every(Boolean);
      if (m.step === 'comes') {
        if (there || since > PATIENCE) next(world, m);
        return;
      }
      if (m.step === 'hands' && there) {
        const ends = since > LASTS.hands - SHAKE.ends;
        const pumps = SHAKE.far * Math.sin(TAU * SHAKE.often * since);
        for (const [p, other] of [
          [she, guest],
          [guest, she],
        ] as const) {
          const size = p.size ?? 1;
          const at = { x: 0.015, y: (SHAKE.high + pumps) / size, z: -(between(p, other) / 2 - 0.03) / size };
          reachTo(p, ends ? HANGS : at, 0.9);
        }
      }
      if (since > LASTS[m.step]) {
        she.hand = guest.hand = null;
        next(world, m);
      }
      return;
    }
    default: {
      const crate = troughIn(world, m.crate);
      const { x, z } = crate && 'x' in crate.at ? crate.at : place;
      const [sin, cos] = [Math.sin(place.heading), Math.cos(place.heading)];
      for (const [p, side] of [
        [she, -1],
        [guest, 1],
      ] as const) {
        const [right, back] = [side * BESIDE.apart, BESIDE.looks];
        goTo(world, p, {
          x: x + right * cos - back * sin,
          z: z + right * sin + back * cos,
          heading:
            m.step === 'opens' || m.step === 'looks' ? place.heading : place.heading + (side * -Math.PI) / 2,
        });
      }
      if (m.step === 'opens' || m.step === 'looks') {
        // There is something to see that is nobody's face.
        she.looks = guest.looks = null;
        return;
      }
      if (m.step === 'waves') she.waves = guest.waves = world.time + 2;
      if (since > LASTS[m.step]) next(world, m);
    }
  }
};
