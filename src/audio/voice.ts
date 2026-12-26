import { drive, filter, hiss, mix, peak, RATE, samples, type Samples } from './dsp.ts';

/**
 * A voice on a bad radio. Nobody recorded any lines, and they will be in many languages, so this only murmurs along:
 * the right length, the rhythm of the words, up for a question and down at the end. The words are on the screen.
 */
export interface Speech {
  /** Notes a second of the vocal cords, before `pitch`. */
  readonly pitch: number;
  /** 1 is an ordinary speed. */
  readonly pace: number;
  readonly seed: number;
}

/** Where the mouth resonates for each vowel, in hertz. */
const VOWELS: Readonly<Record<string, readonly [number, number, number]>> = {
  a: [760, 1320, 2500],
  e: [510, 1880, 2550],
  i: [340, 2180, 2900],
  o: [520, 960, 2450],
  u: [370, 920, 2300],
  y: [330, 1900, 2500],
};
const HISSING = /[sfhzvxcθðʃß]/;
const STOPS = /[ptkbdgq]/;
const HUMMING = /[mnlrwj]/;

interface Piece {
  readonly seconds: number;
  readonly mouth: readonly [number, number, number];
  /** How much of it is voice and how much is breath, 0 to 1. */
  readonly voiced: number;
  readonly breath: number;
  readonly tone: number;
}

/** Any letter of any alphabet, brought down to a plain one or to a vowel picked by its number. */
const plain = (c: string): string => {
  const base = c.normalize('NFD')[0]!.toLowerCase();
  if (/[a-z]/.test(base)) return base;
  if (!/\p{L}/u.test(base)) return base;
  const code = base.codePointAt(0)!;
  return code % 3 === 0 ? 'aeiou'[code % 5]! : 'tnkmsrl'[code % 7]!;
};

const pieces = (text: string, o: Speech): Piece[] => {
  const next = hiss(o.seed);
  const out: Piece[] = [];
  const letters = Array.from(text, plain);
  const slow = 1 / o.pace;
  let mouth: Piece['mouth'] = VOWELS.e!;
  let tone = 1.07;
  let word = 0;
  for (let i = 0; i < letters.length; i++) {
    const c = letters[i]!;
    const v = VOWELS[c];
    if (v) {
      // The first vowel of a longer word is leaned on.
      const first = word === 0 && letters.slice(i, i + 4).filter((x) => /[a-z]/.test(x)).length > 2;
      word++;
      mouth = v;
      out.push({
        seconds: (first ? 0.105 : 0.07) * (1 + 0.2 * next()) * slow,
        mouth,
        voiced: first ? 1 : 0.8,
        breath: 0.05,
        tone: tone * (first ? 1.07 : 1) * (1 + 0.025 * next()),
      });
      tone = 0.93 + (tone - 0.93) * 0.96;
    } else if (STOPS.test(c)) {
      out.push({ seconds: 0.045 * slow, mouth, voiced: 0, breath: 0, tone });
      out.push({ seconds: 0.014, mouth: [900, 1800, 2700], voiced: 0.1, breath: 1, tone });
    } else if (HISSING.test(c))
      out.push({ seconds: 0.055 * slow, mouth: [1500, 2300, 2900], voiced: 0.05, breath: 0.8, tone });
    else if (HUMMING.test(c))
      out.push({ seconds: 0.05 * slow, mouth: [290, 1150, 2200], voiced: 0.55, breath: 0.02, tone });
    else if (/[.!?…。！？]/.test(c)) {
      // The last sound before a stop says whether it was a question.
      const last = out.at(-1);
      if (last)
        out[out.length - 1] = {
          ...last,
          tone: last.tone * (/[?？]/.test(c) ? 1.35 : 0.8),
          seconds: last.seconds * 1.5,
        };
      out.push({ seconds: 0.3 * slow, mouth, voiced: 0, breath: 0, tone });
      tone = 1.07;
      word = 0;
    } else if (/[,;:—–-]/.test(c)) {
      out.push({ seconds: 0.15 * slow, mouth, voiced: 0, breath: 0, tone });
      word = 0;
    } else if (/\s/.test(c)) {
      out.push({ seconds: 0.022 * slow, mouth, voiced: 0.12, breath: 0, tone });
      word = 0;
    }
  }
  return out;
};

/** Half the usual rate: a radio has no treble anyway. */
const STEP = 2;

/** Seconds for the last sound to die away. */
const TAIL = 0.05;

/** Somebody who stands there and talks. `most` seconds is how long it may last. */
export const speak = (text: string, o: Speech, most: number): Samples => {
  let list = pieces(text, o);
  const long = list.reduce((a, p) => a + p.seconds, 0);
  const room = most - TAIL;
  if (long > room) list = list.map((p) => ({ ...p, seconds: (p.seconds * room) / long }));
  const x = samples(Math.min(long, room) + TAIL);
  const next = hiss(o.seed + 9);
  const rate = RATE / STEP;
  const mouth: number[] = [...VOWELS.e!];
  // Each resonance is a small filter that remembers its last two answers. The sound goes through all of them in turn,
  // as it does in a throat. The last one never moves.
  const wide = [85, 105, 170, 260];
  const a = [0, 0, 0, 0];
  const c1 = [0, 0, 0, 0];
  const c2 = [0, 0, 0, 0];
  const last = [0, 0, 0, 0];
  const before = [0, 0, 0, 0];
  let voiced = 0;
  let breath = 0;
  let tone = 1;
  let phase = 0;
  let drift = 0;
  let at = 0;
  let owed = 0;
  let tick = 0;
  for (const p of list) {
    owed += p.seconds * rate;
    const n = Math.floor(owed);
    owed -= n;
    for (let i = 0; i < n && at < x.length - STEP; i++, at += STEP) {
      if ((tick++ & 31) === 0)
        for (let k = 0; k < 4; k++) {
          // Mouths take time to move.
          if (k < 3) mouth[k]! += (p.mouth[k]! - mouth[k]!) * 0.075;
          const r = Math.exp((-Math.PI * wide[k]!) / rate);
          c2[k] = -r * r;
          c1[k] = 2 * r * Math.cos((2 * Math.PI * (k < 3 ? mouth[k]! : 3350)) / rate);
          a[k] = 1 - c1[k]! - c2[k]!;
        }
      voiced += (p.voiced - voiced) * 0.0055;
      breath += (p.breath - breath) * 0.009;
      tone += (p.tone - tone) * 0.0008;
      drift += next() * 0.0006 - drift * 0.0006;
      phase += (o.pitch * tone * (1 + drift)) / rate;
      if (phase >= 1) phase -= 1;
      // How the air stream changes over one puff: it opens slowly and is cut off at once, and the cut is what you hear.
      const puff =
        phase < 0.42
          ? 0.34 * Math.sin((Math.PI * phase) / 0.42)
          : phase < 0.56
            ? -Math.sin((Math.PI * (phase - 0.42)) / 0.28)
            : 0;
      const air = next();
      let y = puff * voiced + air * 0.035 * voiced;
      for (let k = 0; k < 4; k++) {
        y = a[k]! * y + c1[k]! * last[k]! + c2[k]! * before[k]!;
        before[k] = last[k]!;
        last[k] = y;
      }
      // Hisses are made at the teeth and miss the throat.
      y += air * breath * 0.22;
      x[at] = y;
      x[at + 1] = y;
    }
  }
  return x;
};

/** Fades the ends, so that nothing clicks. */
const ends = (x: Samples): Samples => {
  const n = x.length;
  for (let i = 0; i < n; i++) x[i]! *= Math.min(1, i / 400, (n - i) / 900);
  return x;
};

/** The same across a counter, where one hears that it is talk and not what is said. */
export const chatter = (text: string, o: Speech, most: number): Samples => {
  const x = speak(text, o, most);
  filter(x, 'high', 130, 0.7, false);
  filter(x, 'low', 3400, 0.7, false);
  filter(x, 'low', 5200, 0.7, false);
  return peak(ends(x), 0.8);
};

/** A line on the radio. */
export const murmur = (text: string, o: Speech, most: number): Samples => {
  const x = speak(text, o, most);
  // Through the set: thin, a little torn, with the hiss of the channel behind it.
  filter(x, 'high', 420, 0.8, false);
  filter(x, 'high', 260, 0.7, false);
  filter(x, 'low', 2900, 0.8, false);
  peak(x, 1);
  drive(x, 1.5);
  return peak(ends(x), 0.9);
};

/** The key going down or coming up on a radio: a click, and a gasp of noise. */
export const squelch = (closing: boolean, seed: number): Samples => {
  const seconds = closing ? 0.26 : 0.13;
  const next = hiss(seed);
  const x = samples(seconds);
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    const shape = closing
      ? t < 0.02
        ? t / 0.02
        : Math.exp(-(t - 0.02) / 0.075) * (1 - t / seconds)
      : Math.exp(-t / 0.035) * (1 - t / seconds);
    x[i] = next() * shape;
  }
  filter(x, 'high', 500, 0.8, false);
  filter(x, 'low', 3000, 0.9, false);
  const click = samples(0.012);
  for (let i = 0; i < click.length; i++)
    click[i] = Math.sin((2 * Math.PI * 1150 * i) / RATE) * Math.exp(-i / (0.0016 * RATE));
  return peak(mix(peak(x, 0.7), click, 0.6), 0.85);
};

/** The empty channel. */
export const channelHiss = (seed: number): Samples => {
  const next = hiss(seed);
  const x = samples(2).map(next);
  return peak(filter(filter(x, 'high', 600), 'low', 3200), 0.5);
};
