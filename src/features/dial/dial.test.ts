/** Six stations, one knob, and somebody with an evening to spend. */
import { beforeAll, describe, expect, it } from 'vitest';
import { World, type RegistryType, type SimFeature, type Simulation } from '#kernel/index.ts';
import { addText, say } from '#text/text.ts';
import { storySoFar } from '#app/debug/story.ts';
import { Clock, HOUR, hourOf } from '#features/clock/api.ts';
import { fogOn } from '#features/fog/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { showersOn } from '#features/showers/api.ts';
import { said } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Dial, FROM, onAt, partOn, PROGRAMMES, STATIONS, through, TO, tuned, VOICES, WIDE } from './api.ts';
import { programmes, stations } from './stations.ts';
import text from './text.ts';
import { Copy, placeIn, whole } from './ui/copy.ts';
import { Knob } from './ui/knob.ts';

beforeAll(() => addText(text));

/** Only what the stations need to know: the time, and what has been done. */
const evening = (hour = 19, day = 1, seed = 1): World => {
  const world = new World(seed);
  for (const s of [Clock, Jobs, Dial] as const) world.setState(s as typeof Dial, s.create(world) as never);
  for (const c of [...stations, ...programmes]) world.addContent(c);
  Object.assign(world.state(Clock), { hours: (day - 1) * 24 + hour, since: 0 });
  return world;
};
const all = <T>(type: RegistryType<T>): { id: string; value: T }[] =>
  [...evening().content(type)].map(([id, value]) => ({ id, value }));
const masts = all(STATIONS);
const sent = all(PROGRAMMES);

describe('the stations', () => {
  it('stand far enough apart, on the scale, and all of them are there in the evening', () => {
    const at = masts.map((s) => s.value.kilohertz).sort((a, b) => a - b);
    for (const [i, k] of at.entries()) {
      expect(k).toBeGreaterThan(FROM + WIDE);
      expect(k).toBeLessThan(TO - WIDE);
      if (i > 0) expect(k - at[i - 1]!).toBeGreaterThan(6 * WIDE);
    }
    for (const { id, value } of masts) expect(value.reach(21), id).toBeGreaterThan(0.6);
    // By day there is nobody but the government.
    expect(masts.filter((s) => s.value.reach(13) > 0).map((s) => s.id)).toEqual(['campion']);
  });

  it('never send two things at once, and nothing while they are off the air', () => {
    for (const { id, value } of masts) {
      const mine = sent.filter((p) => p.value.station === id);
      const times = mine
        .flatMap((p) => p.value.at.map((at) => [at, at + p.value.lasts] as const))
        .sort(([a], [b]) => a - b);
      expect(times.length, id).toBeGreaterThan(0);
      for (const [i, [from, to]] of times.entries()) {
        if (i > 0) expect(from, id).toBeGreaterThanOrEqual(times[i - 1]![1]);
        for (const h of [from, to]) expect(value.reach(h % 24), `${id} at ${h}`).toBeGreaterThan(0.5);
      }
    }
  });

  it('come in where they are, whistle beside it, and are gone a little further on', () => {
    expect(through(0)).toBe(1);
    expect(through(1)).toBe(1);
    expect(through(4)).toBeGreaterThan(0.3);
    expect(through(4)).toBeLessThan(0.9);
    expect(through(WIDE)).toBe(0);
    const world = evening(21);
    const d = world.state(Dial);
    d.at = 780;
    expect(tuned(world)).toMatchObject({ id: 'campion', off: 0 });
    expect(tuned(world)!.clear).toBeGreaterThan(0.8);
    d.at = 784;
    expect(tuned(world)!.clear).toBeLessThan(0.8);
    d.at = 850;
    expect(tuned(world)).toBeUndefined();
    d.at = 640;
    expect(tuned(world)?.id).toBe('front');
    // They have gone home by ten.
    const late = evening(22);
    late.state(Dial).at = 640;
    expect(tuned(late)).toBeUndefined();
  });
});

describe('the programmes', () => {
  it('have words for every evening, which fit without anybody having to hurry', () => {
    const jobs = ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'sorrel.stores', 'wire-gap', 'heavy.flour'];
    for (const { id, value } of sent) {
      const world = evening();
      // The most there can be to say.
      if (id === 'news' || id === 'claims')
        world.state(Jobs).done.push(...jobs.map((about) => ({ about }) as never));
      for (let day = 1; day <= 40; day++) {
        const part = ((day - 1) % (value.parts ?? 1)) + 1;
        const lines = value.lines(world, { day, at: value.at[0]!, part });
        for (const l of lines) {
          expect(VOICES[l.who], l.who).toBeDefined();
          expect(text[l.line as keyof typeof text], l.line).toBeDefined();
        }
        const long = whole(lines.map((l) => say(l.line, l.params))) / (value.lasts * HOUR);
        expect(long, `${id} ${part} on day ${day}`).toBeLessThan(1);
        expect(long, `${id} ${part} on day ${day}`).toBeGreaterThan(0.33);
      }
    }
  });

  it('go on where you left off, however many evenings you were away', () => {
    const world = evening();
    const { heard } = world.state(Dial);
    expect(partOn(world, 'bear', 3)).toBe(1);
    heard.bear = { parts: 1, day: 3 };
    // The same evening it is still the same part.
    expect(partOn(world, 'bear', 3)).toBe(1);
    expect(partOn(world, 'bear', 4)).toBe(2);
    expect(partOn(world, 'bear', 9)).toBe(2);
    heard.bear = { parts: 5, day: 9 };
    expect(partOn(world, 'bear', 10)).toBe(1);
    // The keeper has been relieved, and is not going back.
    heard.log = { parts: 6, day: 9 };
    expect(partOn(world, 'log', 10)).toBe(6);
  });

  it('know what you did, say it in their own way, and only until you have heard it', () => {
    const world = evening();
    const deeds = (id: string): string[] =>
      world
        .define(PROGRAMMES, id)
        .lines(world, { day: 4, at: 18, part: 1 })
        .map((l) => l.line)
        .filter((l) => l.includes('.deed.'));
    expect(deeds('news')).toEqual([]);
    world.state(Jobs).done.push({ about: 'sorrel.flour' } as never);
    expect(deeds('news')).toEqual(['dial.news.deed.flour']);
    expect(deeds('claims')).toEqual(['dial.claims.deed.flour']);
    world.state(Dial).news.push('dial.news.deed.flour');
    expect(deeds('news')).toEqual([]);
    expect(deeds('claims')).toEqual(['dial.claims.deed.flour']);
  });

  it('get tomorrow’s weather right, whatever else they say', () => {
    let [rain, dry, fog] = [0, 0, 0];
    for (let seed = 1; seed < 9; seed++)
      for (let day = 1; day < 12; day++) {
        const world = evening(18, day, seed);
        const lines = world
          .define(PROGRAMMES, 'news')
          .lines(world, { day, at: 18, part: 1 })
          .filter((l) => l.line.startsWith('dial.tomorrow.'));
        const first = showersOn(day + 1, seed)[0]?.from;
        const wet = lines.find((l) => l.line === 'dial.tomorrow.rain');
        if (wet) {
          rain++;
          expect(Math.abs(first! - day * 24 - Number(wet.params!.hour))).toBeLessThanOrEqual(1);
        } else {
          dry++;
          expect(lines.map((l) => l.line)).toContain('dial.tomorrow.dry');
          expect(first === undefined || first - day * 24 >= 19).toBe(true);
        }
        const misty = lines.some((l) => l.line === 'dial.tomorrow.fog');
        expect(misty).toBe(fogOn(day + 1, seed) > 12);
        if (misty) fog++;
      }
    for (const n of [rain, dry, fog]) expect(n).toBeGreaterThan(3);
  });
});

/** Enough of the rules to see that a game of chess is one. Squares are numbers: files 1 to 8, plus ten for every rank. */
class Board {
  readonly #men = new Map<number, { readonly white: boolean; readonly kind: string }>();

  constructor() {
    const back = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
    for (const [i, kind] of back.entries())
      for (const [rank, white, what] of [
        ...[[1, true, kind] as const, [2, true, 'pawn'] as const],
        ...[[8, false, kind] as const, [7, false, 'pawn'] as const],
      ])
        this.#men.set(rank * 10 + i + 1, { white, kind: what });
  }

  static square = (name: string): number => Number(name[1]) * 10 + name.charCodeAt(0) - 96;

  #reaches(from: number, to: number): boolean {
    const { kind, white } = this.#men.get(from)!;
    const dx = (to % 10) - (from % 10);
    const dy = Math.floor(to / 10) - Math.floor(from / 10);
    const [ax, ay] = [Math.abs(dx), Math.abs(dy)];
    const there = this.#men.get(to);
    if (there?.white === white || from === to) return false;
    if (kind === 'knight') return ax * ay === 2;
    if (kind === 'king') return Math.max(ax, ay) === 1;
    if (kind === 'pawn') {
      const on = white ? 1 : -1;
      if (there) return dy === on && ax === 1;
      const home = Math.floor(from / 10) === (white ? 2 : 7);
      return dx === 0 && (dy === on || (home && dy === 2 * on && !this.#men.has(from + 10 * on)));
    }
    const straight = ax === 0 || ay === 0;
    if (!(straight ? kind !== 'bishop' : ax === ay && kind !== 'rook')) return false;
    const step = Math.sign(dx) + 10 * Math.sign(dy);
    for (let s = from + step; s !== to; s += step) if (this.#men.has(s)) return false;
    return true;
  }

  check(white: boolean): boolean {
    const [king] = [...this.#men].find(([, m]) => m.kind === 'king' && m.white === white)!;
    return [...this.#men].some(([s, m]) => m.white !== white && this.#reaches(s, king));
  }

  /** Every way in which that kind of man of that side can get there and not leave its king in check. */
  ways(white: boolean, kind: string, to: number): number[] {
    return [...this.#men]
      .filter(([s, m]) => m.white === white && m.kind === kind && this.#reaches(s, to))
      .map(([s]) => s)
      .filter((from) => {
        const took = this.#men.get(to);
        this.move(from, to);
        const bad = this.check(white);
        this.move(to, from);
        if (took) this.#men.set(to, took);
        return !bad;
      });
  }

  takes(to: number): boolean {
    return this.#men.has(to);
  }

  move(from: number, to: number): void {
    this.#men.set(to, this.#men.get(from)!);
    this.#men.delete(from);
  }

  mate(white: boolean): boolean {
    const kinds = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
    const squares = Array.from({ length: 64 }, (_, i) => (Math.floor(i / 8) + 1) * 10 + (i % 8) + 1);
    return this.check(white) && kinds.every((k) => squares.every((s) => this.ways(white, k, s).length === 0));
  }
}

describe('the game of chess', () => {
  it('is one that can be played, move by move, and ends in mate', () => {
    const world = evening();
    const board = new Board();
    let white = true;
    let moves = 0;
    let end = '';
    for (let part = 1; part <= 4; part++)
      for (const l of world.define(PROGRAMMES, 'game').lines(world, { day: part, at: 21, part })) {
        const words = say(l.line);
        const m = /\b(pawn|knight|bishop|rook|queen)\b[^.]*?\b(to|takes) ([a-h][1-8])/i.exec(words);
        const castles = words.includes('castling, the long way');
        if (!m && !castles) continue;
        expect(l.who, words).toBe(white ? 'bram' : 'ilse');
        if (m) {
          const [, kind = '', how, square = ''] = m;
          const to = Board.square(square);
          expect(board.takes(to), words).toBe(how === 'takes');
          // The other one is the one that has not moved yet.
          const ways = board
            .ways(white, kind.toLowerCase(), to)
            .filter((from) => !words.includes('other knight') || from > 80);
          expect(ways, words).toHaveLength(1);
          board.move(ways[0]!, to);
        } else {
          board.move(15, 13);
          board.move(11, 14);
        }
        white = !white;
        moves++;
        expect(board.check(white), words).toBe(/\b(check|mate)\b/i.test(words));
        end = words;
      }
    expect(moves).toBe(33);
    expect(end).toContain('mate');
    expect(board.mate(false)).toBe(true);
  });
});

describe('what one understands', () => {
  const lines = ['One two three four five.', 'Six.', 'Seven eight nine.'];

  it('is one line after the other, faster if there is little room', () => {
    expect(placeIn(lines, 60, 0.5)).toBeUndefined();
    expect(placeIn(lines, 60, 1.3)).toMatchObject({ line: 0 });
    const end = whole(lines);
    expect(placeIn(lines, 60, end - 0.1)).toMatchObject({ line: 2 });
    expect(placeIn(lines, 60, end + 0.1)).toBeUndefined();
    expect(placeIn(lines, end / 2, end / 2 - 0.1)).toMatchObject({ line: 2 });
    const quick = placeIn(lines, end / 2, 1)!;
    expect(quick.line).toBe(0);
    expect(quick.seconds).toBeCloseTo(placeIn(lines, 60, 2)!.seconds / 2, 6);
  });

  it('is all of it where it comes in well, and less the worse it does', () => {
    const line = 'The lamp was lit at five, and the fog came in to look at it.';
    const heard = (clear: number): string => {
      const c = new Copy();
      let out = '';
      for (let s = 0; s <= 1.0001; s += 0.01) out = c.hear('a', line, s, clear);
      return out;
    };
    const lost = (s: string): number => s.split('·').length - 1;
    expect(heard(0.9)).toBe(line);
    expect(lost(heard(0.4))).toBeLessThan(12);
    expect(lost(heard(0.25))).toBeGreaterThan(lost(heard(0.4)));
    expect(heard(0)).toMatch(/^[·\s,.]+$/);
    // One can always see how long the words were.
    expect(heard(0)).toHaveLength(line.length);
  });

  it('begins in the middle for whoever comes in late', () => {
    const c = new Copy();
    expect(c.hear('a', 'Good evening to everybody at sea.', 0, 1)).toBe('');
    expect(c.hear('a', 'Good evening to everybody at sea.', 0.4, 1)).toMatch(/^Good evening/);
    const late = new Copy();
    late.hear('a', 'Good evening to everybody at sea.', 0.5, 1);
    expect(late.hear('a', 'Good evening to everybody at sea.', 1, 1)).toMatch(/^… .*at sea\.$/);
  });
});

describe('the knob', () => {
  const turned = (push: number, seconds: number, off?: number): number => {
    const k = new Knob();
    let sum = 0;
    for (let t = 0; t < seconds; t += 1 / 60) sum += k.turn(push, off, 1 / 60);
    return sum;
  };

  it('goes a little way for a touch, and all the way in a few seconds', () => {
    expect(turned(1, 0.1)).toBeLessThan(3);
    expect(turned(1, 0.1)).toBeGreaterThan(0.8);
    expect(turned(1, 8)).toBeGreaterThan(TO - FROM);
    expect(turned(-1, 1)).toBeCloseTo(-turned(1, 1), 6);
    // Half a push is much less than half as fast, and near a station it is slower still.
    expect(turned(0.5, 1)).toBeLessThan(turned(1, 1) * 0.3);
    expect(turned(1, 1, 3)).toBeLessThan(turned(1, 1) * 0.5);
  });

  it('finds the last bit by itself, and leaves everything else alone', () => {
    const k = new Knob();
    let off = 3.5;
    for (let i = 0; i < 120; i++) off += k.turn(0, off, 1 / 60);
    expect(off).toBeCloseTo(0, 6);
    expect(k.turn(0, 6, 1)).toBe(0);
    expect(k.turn(0, undefined, 1)).toBe(0);
  });
});

describe('Dagny’s other radio', () => {
  let features: SimFeature[];
  beforeAll(async () => {
    features = await allFeatures();
  });
  interface Set {
    readonly sim: Simulation;
    readonly events: string[];
    readonly tune: (to: number) => void;
    readonly wait: (seconds: number, done?: () => boolean) => void;
  }
  const camp = async (hour: number): Promise<Set> => {
    const sim = await startSim(features);
    storySoFar(sim, hour);
    const events: string[] = [];
    sim.listen((e) => {
      if (e.type === 'dial:found') events.push(`found ${e.data.station}`);
      if (e.type === 'dial:heard') events.push(`heard ${e.data.programme} ${e.data.part}`);
    });
    return {
      ...{ sim, events },
      tune: (to) => sim.send('dial:tune', { to }),
      wait(seconds, done) {
        const end = sim.world.time + seconds;
        while (sim.world.time < end && !done?.()) sim.advance(0.1);
      },
    };
  };

  it('finds a station, hears its story to the end, and gets the next part on another evening', async () => {
    const { sim, events, tune, wait } = await camp(18.95);
    const { world } = sim;
    const d = world.state(Dial);
    // Nothing turns while it is off.
    tune(780);
    wait(0.2);
    expect(d.at).not.toBe(780);
    sim.send('dial:open', {});
    tune(780);
    wait(5);
    expect(d.on).toBe(true);
    expect(events).toEqual(['found campion']);
    wait(0.5 * HOUR, () => events.length > 1);
    expect(events).toEqual(['found campion', 'heard bear 1']);
    expect(d.heard.bear).toEqual({ parts: 1, day: 1 });
    expect(said('dial.first')(world)).toBe(true);
    expect(partOn(world, 'bear', 2)).toBe(2);
    // It is over, and is not heard twice.
    wait(20);
    expect(events).toHaveLength(2);
    expect(d.sent).toBeNull();
  });

  it('does not count what was only passed by, or never understood', async () => {
    const { sim, events, tune, wait } = await camp(18.99);
    const { world } = sim;
    const d = world.state(Dial);
    sim.send('dial:open', {});
    // Beside it: one hears that somebody is there.
    tune(787.5);
    wait(0.5 * HOUR, () => hourOf(world) > 19.5);
    expect(events).toEqual([]);
    expect(d.found).toEqual([]);
    tune(1270);
    wait(12);
    expect(onAt(world, 'ship')?.id).toBe('log');
    expect(d.sent?.programme).toBe('log');
    expect(events).toEqual(['found ship']);
    tune(1000);
    wait(1);
    expect(d.sent).toBeNull();
    expect(events).toEqual(['found ship']);
  });

  it('is off when the engine starts, and cannot be switched on then', async () => {
    const { sim, wait } = await camp(20);
    const d = sim.world.state(Dial);
    sim.send('dial:open', {});
    wait(0.5);
    expect(d.on).toBe(true);
    sim.send('flight:engine', { on: true });
    wait(1);
    expect(d.on).toBe(false);
    sim.send('dial:open', {});
    wait(0.5);
    expect(d.on).toBe(false);
  });

  it('is where it was in a game that has been saved', async () => {
    const { sim, tune, wait } = await camp(19.05);
    sim.send('dial:open', {});
    tune(780);
    wait(20);
    const back = await startSim(features, { save: sim.save() });
    expect(back.world.state(Dial)).toEqual(sim.world.state(Dial));
    expect(back.world.state(Dial).sent?.programme).toBe('bear');
  });
});
