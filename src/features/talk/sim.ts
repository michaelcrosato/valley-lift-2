import { defineService, defineSim, type World } from '#kernel/index.ts';
import { ask, hush, say } from '#features/radio/api.ts';
import {
  REMARKS,
  SILENCES,
  Talk,
  type Later,
  type Moment,
  type Occasion,
  type Remark,
  type Told,
} from './api.ts';

/** Every remark by what gives the occasion for it, so most events cost nothing. */
const Remarks =
  defineService<ReadonlyMap<Occasion, readonly (readonly [id: string, r: Remark])[]>>('talk.remarks');

const speaker = (r: Remark): string => (typeof r.who === 'string' ? r.who : r.who[0]!);
const weight = (r: Remark): number => (r.when?.length ?? 0) + (r.once ? 1 : 0);
const about = (world: World, r: Remark, m: Moment<Occasion>): string | undefined =>
  typeof r.once === 'function' ? String(r.once(world, m)) : undefined;

/** Seconds for which nobody says the same again in other words. */
const SAME = 60;
const justSaid = (world: World, id: string, topic: string): boolean => {
  const { told } = world.state(Talk);
  for (const [other, r] of world.content(REMARKS))
    if (r.topic === topic && other !== id && world.time - (told[other]?.at ?? -Infinity) < SAME) return true;
  return false;
};

const fits = (world: World, id: string, r: Remark, m: Moment<Occasion>): boolean => {
  const told = world.state(Talk).told[id];
  if (told) {
    if (r.once === true || (r.once && told.about === about(world, r, m))) return false;
    if (r.every !== undefined && world.time - told.at < r.every) return false;
  }
  if (r.when?.every((w) => w(world, m)) === false) return false;
  return r.topic === undefined || !justSaid(world, id, r.topic);
};

/** One of the ways to put it. All of them have their turn before any has another, and none that was heard just now. */
const choose = (world: World, id: string, ways: number): Pick<Told, 'way' | 'past' | 'left'> => {
  const told = world.state(Talk).told[id];
  const apart = Math.max(1, Math.floor(ways / 2));
  const past = told?.past ?? (told?.way === undefined ? [] : [told.way]);
  let left = (told?.left ?? []).filter((n) => n <= ways);
  if (left.length === 0) left = Array.from({ length: ways }, (_, i) => i + 1);
  const fresh = left.filter((n) => !past.includes(n));
  const way = world.rng('talk').pick(fresh.length > 0 ? fresh : left);
  return { way, past: [...past, way].slice(-apart), left: left.filter((n) => n !== way) };
};

/** The line that gave the occasion, if a line did. */
const heard = (r: Remark, m: Moment<Occasion>): string | undefined =>
  r.on === 'radio:say' || r.on === 'radio:answered' ? (m as { readonly line: string }).line : undefined;

const quiet = (world: World, who: string, id: string, r: Remark): boolean => {
  if (r.urgency === 'now') return false;
  for (const { who: whose, but, when } of world.content(SILENCES).values())
    if ((whose ?? who) === who && ![but].flat().some((b) => id.startsWith(b)) && when(world)) return true;
  return false;
};

const utter = (world: World, l: Later, behind?: string): void => {
  const r = world.content(REMARKS).get(l.id);
  // Saved by a version that knew a remark this one does not.
  if (!r) return;
  if (r.ask) {
    const [who, line] = l.lines[0]!;
    const answers = r.ask.answers.map((a) => ({ id: a, text: `${l.id}.${a}` }));
    ask(world, { id: l.id, who, line, params: l.params, answers, seconds: r.ask.seconds });
    return;
  }
  l.lines.forEach(([who, line], i) =>
    say(world, who, line, l.params, r.urgency, i > 0 ? l.lines[i - 1]![1] : behind),
  );
};

const speak = (world: World, id: string, r: Remark, m: Moment<Occasion>): void => {
  const s = world.state(Talk);
  const put = typeof r.who === 'string' && r.ways !== undefined ? choose(world, id, r.ways) : undefined;
  const of = about(world, r, m);
  s.told[id] = {
    at: world.time,
    ...(of === undefined ? {} : { about: of }),
    ...put,
  };
  if (r.hush) {
    s.later = [];
    hush(world);
  }
  const lines =
    typeof r.who === 'string'
      ? [[r.who, put === undefined ? id : `${id}.${put.way}`] as const]
      : r.who.map((who, i) => [who, `${id}.${i + 1}`] as const);
  const wait = typeof r.after === 'function' ? r.after(world) : (r.after ?? 0);
  const line: Later = {
    at: world.time + wait,
    id,
    lines,
    params: r.params?.(world, m) ?? {},
  };
  if (wait > 0) s.later.push(line);
  else utter(world, line, heard(r, m));
};

/** Something happened, or time passed. Whoever has something to say about it says the thing that fits best. */
const consider = (world: World, on: Occasion, m: Moment<Occasion>): void => {
  const best = new Map<string, { id: string; r: Remark }[]>();
  for (const [id, r] of world.use(Remarks).get(on) ?? []) {
    const who = speaker(r);
    const so = best.get(who);
    if (so && weight(so[0]!.r) > weight(r)) continue;
    if (!fits(world, id, r, m) || quiet(world, who, id, r)) continue;
    if (so && weight(so[0]!.r) === weight(r)) so.push({ id, r });
    else best.set(who, [{ id, r }]);
  }
  for (const list of best.values()) {
    const { id, r } = list.length === 1 ? list[0]! : world.rng('talk').pick(list);
    speak(world, id, r, m);
  }
};

export default defineSim({
  id: 'talk',
  requires: ['radio'],
  states: [Talk],
  setup(world) {
    const by = new Map<Occasion, [string, Remark][]>();
    for (const [id, r] of world.content(REMARKS)) by.set(r.on, [...(by.get(r.on) ?? []), [id, r]]);
    world.provide(Remarks, by);
  },
  any: (e, world) => consider(world, e.type, e.data),
  systems: [
    {
      id: 'talk.watch',
      phase: 'story',
      every: 0.25,
      run(world) {
        const s = world.state(Talk);
        const due = s.later.filter((l) => l.at <= world.time);
        if (due.length > 0) {
          s.later = s.later.filter((l) => l.at > world.time);
          for (const l of due) utter(world, l);
        }
        consider(world, 'watch', undefined);
      },
    },
  ],
});
