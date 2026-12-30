import { clamp, clamp01, hashString, smoothstep } from '#kernel/index.ts';

/** Silence before the first line of a programme, and between two lines. */
const LEAD = 1.2;
const GAP = 0.6;

/** Seconds somebody on the wireless takes for a line. They do not know that you are reading along, and do not wait. */
export const saying = (text: string): number => Math.max(2, 1.1 + text.length * 0.055);

/** Where in a programme it is: which line, counted from 0, how far into it, and how long that one is. */
export interface Place {
  readonly line: number;
  readonly into: number;
  readonly seconds: number;
}

/** How long a whole programme takes if nobody hurries. */
export const whole = (texts: readonly string[]): number =>
  LEAD + texts.reduce((sum, text) => sum + saying(text) + GAP, 0);

/**
 * Which line is being said so many seconds after it began. In the pause after a line that line still counts, and `into`
 * runs on past its end. If the words do not fit into `room` seconds, everybody talks faster.
 */
export const placeIn = (texts: readonly string[], room: number, seconds: number): Place | undefined => {
  const haste = Math.max(1, whole(texts) / room);
  let left = seconds * haste - LEAD;
  if (left < 0) return undefined;
  for (const [line, text] of texts.entries()) {
    const long = saying(text);
    if (left < long + GAP) return { line, into: left / haste, seconds: long / haste };
    left -= long + GAP;
  }
  return undefined;
};

/** What a letter becomes that did not get through. Spaces and commas can be guessed. */
const LOST = '·';
/** The words are there a little before the voice is through with them. */
const AHEAD = 0.9;

/** A line as it comes in: letter by letter, and without those that went under in the noise. */
export class Copy {
  text = '';
  #key = '';
  #letters: string[] = [];
  #have = 0;
  #seed = 0;

  /** `share` is how much of the line has been said, 0 to 1, and `clear` how well one understands it just now. */
  hear(key: string, line: string, share: number, clear: number): string {
    const upTo = (n: number): number =>
      clamp(Math.floor((n / AHEAD) * this.#letters.length), 0, this.#letters.length);
    if (key !== this.#key) {
      this.#key = key;
      this.#letters = Array.from(line);
      this.#seed = hashString(line);
      this.#have = upTo(share);
      // Whoever comes in late has missed how it began.
      this.text = this.#have > 3 ? '… ' : '';
      if (this.#have <= 3) this.#have = 0;
    }
    const lost = 1 - smoothstep(0.08, 0.5, clear);
    const to = upTo(share);
    for (; this.#have < to; this.#have++) {
      const letter = this.#letters[this.#have]!;
      const luck = clamp01(((this.#seed + this.#have * 7919) % 997) / 997);
      this.text += luck < lost && /[\p{L}\p{N}]/u.test(letter) ? LOST : letter;
    }
    return this.text;
  }

  clear(): void {
    this.#key = '';
    this.text = '';
  }
}
