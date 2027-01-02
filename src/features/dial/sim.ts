import { clamp, defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { HOUR } from '#features/clock/api.ts';
import '#features/fog/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { playerAt } from '#features/places/api.ts';
import '#features/showers/api.ts';
import { remark, said } from '#features/talk/api.ts';
import {
  Dial,
  FROM,
  goneOf,
  mayListen,
  onAt,
  partOn,
  PROGRAMMES,
  TO,
  tuned,
  WIDE,
  type DialData,
} from './api.ts';
import { programmes, stations } from './stations.ts';

/** Seconds between two looks at what comes in. */
const EVERY = 0.25;
/** Seconds a station has to be there until it gets its pencil mark, and how clear it has to be. */
const TAKES = 3;
const CLEAR = 0.4;
/** What share of a programme one has to have understood to have heard it, and when it is as good as over. */
const MOST = 0.6;
const OVER = 0.93;

/** Counts a programme as heard, if it was. */
const enough = (world: World, d: DialData): void => {
  const { sent } = d;
  if (!sent) return;
  const { lasts } = world.define(PROGRAMMES, sent.programme);
  if (d.understood < lasts * HOUR * MOST) return;
  d.understood = -1e6;
  const h = d.heard[sent.programme];
  // The same evening once more is not the next one.
  if (h?.day === sent.day) return;
  d.heard[sent.programme] = { parts: (h?.parts ?? 0) + 1, day: sent.day };
  for (const { line } of sent.lines) if (/\.deed\./.test(line) && !d.news.includes(line)) d.news.push(line);
  world.emit('dial:heard', { programme: sent.programme, part: sent.part });
};

const away = (world: World, d: DialData): void => {
  enough(world, d);
  d.station = null;
  d.stood = 0;
  d.sent = null;
  d.understood = 0;
};

const listen = (world: World): void => {
  const d = world.state(Dial);
  if (!d.on) return;
  if (!mayListen(world)) {
    d.on = false;
    away(world, d);
    return;
  }
  const t = tuned(world);
  const id = t && Math.abs(t.off) < WIDE ? t.id : null;
  if (id !== d.station) {
    away(world, d);
    d.station = id;
  }
  if (!t || id === null) return;

  const air = onAt(world, id);
  if (d.sent && (air?.id !== d.sent.programme || air.begun !== d.sent.begun)) {
    enough(world, d);
    d.sent = null;
    d.understood = 0;
  }
  if (air && !d.sent) {
    const day = Math.floor(air.begun / 24) + 1;
    const part = partOn(world, air.id, day);
    const on = { day, at: air.begun % 24, part };
    const lines = world.define(PROGRAMMES, air.id).lines(world, on);
    d.sent = { programme: air.id, begun: air.begun, day, part, lines };
    d.understood = 0;
  }
  const clear = t.clear > CLEAR;
  if (clear && d.sent) {
    d.understood += EVERY;
    if (goneOf(world, d.sent) > world.define(PROGRAMMES, d.sent.programme).lasts * HOUR * OVER)
      enough(world, d);
  }
  d.stood = clear ? d.stood + EVERY : 0;
  if (d.stood >= TAKES && !d.found.includes(id)) {
    d.found.push(id);
    world.emit('dial:found', { station: id, count: d.found.length });
  }
};

const home = (world: World): boolean => playerAt(world)?.place === HOME;
type Heard = GameEvents['dial:heard'];
type Found = GameEvents['dial:found'];
/** What Dagny says about a station when you find it. The first one she has something else to say about. */
const about = (id: string, station: string): ReturnType<typeof remark> =>
  remark(id, {
    ...{ on: 'dial:found', who: 'dagny', once: true, after: 1.5, urgency: 'next' },
    when: [home, (_: World, e: Found) => e.station === station && e.count > 1 && e.count < 6],
  });
const ended =
  (programme: string, part: number) =>
  (_: World, e: Heard): boolean =>
    e.programme === programme && e.part === part;
const closing = { on: 'dial:heard', who: 'dagny', once: true, after: 1.2, urgency: 'next' } as const;

/** Dagny's second receiver. It only listens, and there is a war on, so every evening there is something on it. */
export default defineSim({
  id: 'dial',
  requires: [
    'clock',
    'dagny',
    'flight',
    'fog',
    'jobs',
    'larkspur',
    'net',
    'outfit',
    'people',
    'showers',
    'talk',
  ],
  states: [Dial],
  systems: [{ id: 'dial.listen', phase: 'story', every: EVERY, run: listen }],
  commands: {
    'dial:open'(_, world) {
      if (mayListen(world)) world.state(Dial).on = true;
    },
    'dial:close'(_, world) {
      const d = world.state(Dial);
      if (!d.on) return;
      d.on = false;
      away(world, d);
    },
    'dial:tune'({ to }, world) {
      const d = world.state(Dial);
      if (d.on && Number.isFinite(to)) d.at = clamp(to, FROM, TO);
    },
  },
  milestones: ['dial:heard'],
  content: [
    ...stations,
    ...programmes,
    remark('dial.first', {
      ...{ on: 'dial:found', who: 'dagny', once: true, after: 1.5, urgency: 'next' },
      when: [home, (_, e) => e.count === 1],
    }),
    about('dial.found.campion', 'campion'),
    about('dial.found.front', 'front'),
    about('dial.found.hotel', 'hotel'),
    about('dial.found.ship', 'ship'),
    about('dial.found.chess', 'chess'),
    about('dial.found.kitchen', 'kitchen'),
    remark('dial.found.all', {
      ...{ on: 'dial:found', who: 'dagny', once: true, after: 2, urgency: 'next' },
      when: [home, (_, e) => e.count >= stations.length],
    }),
    remark('dial.end.bear', {
      ...{ on: 'dial:heard', who: ['tilda', 'dagny', 'tilda'], once: true, after: 3, urgency: 'next' },
      when: [home, onNet('sorrel'), said('dial.first'), ended('bear', 5)],
    }),
    remark('dial.end.game.1', { ...closing, when: [home, ended('game', 3)] }),
    remark('dial.end.game.2', { ...closing, when: [home, ended('game', 4)] }),
    remark('dial.end.late', { ...closing, when: [home, ended('late', 4)] }),
    remark('dial.end.log', { ...closing, when: [home, ended('log', 5)] }),
    remark('dial.end.letters', { ...closing, when: [home, ended('letters', 3)] }),
    remark('dial.end.recipes', { ...closing, when: [home, ended('recipes', 4)] }),
  ],
});
