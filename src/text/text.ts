import { computed, signal } from '@preact/signals';
import { IntlMessageFormat } from 'intl-messageformat';
import type { MessageId, TextTable } from './messages.ts';

export type Values = Readonly<Record<string, string | number>>;

/** Finished translations, by language: src/text/locales/<language>.json, each a flat list of id and line. */
const LOCALES = import.meta.glob<Record<string, string>>('./locales/*.json', { import: 'default' });

/** Not a language: every line longer and with accents. Shows text that was hard-coded or does not fit. */
export const TEST_LANGUAGE = 'en-XA';

const english = new Map<string, string>();
const translated = signal<Readonly<Record<string, string>>>({});
export const language = signal('en');
/** Which way the page reads. */
export const direction = computed(() => {
  try {
    const l = new Intl.Locale(language.value) as Intl.Locale & {
      getTextInfo?(): { direction: 'ltr' | 'rtl' };
      textInfo?: { direction: 'ltr' | 'rtl' };
    };
    return (l.getTextInfo?.() ?? l.textInfo)?.direction ?? 'ltr';
  } catch {
    return 'ltr';
  }
});

const ready = new Map<string, IntlMessageFormat>();

export const addText = (table: TextTable): void => {
  for (const [id, [line]] of Object.entries(table)) {
    if (english.has(id)) throw new Error(`Two features have a line called "${id}"`);
    english.set(id, line);
  }
  ready.clear();
};

/** Languages the player can pick, each by its own name for itself. */
export const languages = (): { id: string; name: string }[] => [
  { id: 'en', name: 'English' },
  ...Object.keys(LOCALES)
    .map((path) => path.replace(/^.*\/|\.json$/g, ''))
    .map((id) => ({ id, name: new Intl.DisplayNames([id], { type: 'language' }).of(id) ?? id })),
];

export const setLanguage = async (id: string): Promise<void> => {
  const load = LOCALES[`./locales/${id}.json`];
  const table = load ? await load() : {};
  ready.clear();
  translated.value = table;
  language.value = load || id === TEST_LANGUAGE ? id : 'en';
};

/** The best language there is for this browser, until the player picks one. */
export const guessLanguage = (wanted: readonly string[]): string => {
  const known = languages().map((l) => l.id);
  for (const w of wanted) {
    const hit = known.find((k) => k === w) ?? known.find((k) => k.split('-')[0] === w.split('-')[0]);
    if (hit) return hit;
  }
  return 'en';
};

const ACCENTS = new Map(
  Object.entries({
    a: 'á',
    c: 'ç',
    d: 'ð',
    e: 'é',
    g: 'ĝ',
    h: 'ĥ',
    i: 'î',
    j: 'ĵ',
    k: 'ķ',
    l: 'ļ',
    n: 'ñ',
    o: 'ö',
    r: 'ŕ',
    s: 'š',
    t: 'ţ',
    u: 'û',
    w: 'ŵ',
    y: 'ý',
    z: 'ž',
    A: 'Å',
    C: 'Ç',
    D: 'Ð',
    E: 'É',
    G: 'Ĝ',
    H: 'Ĥ',
    I: 'Î',
    L: 'Ļ',
    N: 'Ñ',
    O: 'Ö',
    R: 'Ŕ',
    S: 'Š',
    T: 'Ţ',
    U: 'Û',
    Y: 'Ý',
    Z: 'Ž',
  }),
);

/** German and Finnish run about a third longer than English: longer words in labels, more words in sentences. */
const stretch = (s: string): string => {
  const more = Math.ceil(s.replace(/[^A-Za-z]/g, '').length * 0.35);
  const extra = more < 6 ? '·'.repeat(more) : ` ${'·'.repeat(more).replace(/·{6}(?=·)/g, '$& ')}`;
  return s.replace(/[A-Za-z]/g, (c) => ACCENTS.get(c) ?? c) + extra;
};
const shown = (s: string): string => (language.value === TEST_LANGUAGE ? stretch(s) : s);

const message = (id: string): IntlMessageFormat | undefined => {
  // Reading these makes anything that shows the line follow a change of language.
  const lang = language.value;
  const line = translated.value[id] ?? english.get(id);
  if (line === undefined) return undefined;
  let m = ready.get(id);
  if (!m) {
    m = new IntlMessageFormat(line, lang === TEST_LANGUAGE ? 'en' : lang);
    ready.set(id, m);
  }
  return m;
};

export const hasText = (id: string): boolean => english.has(id);
export const allText = (): ReadonlyMap<string, string> => english;

/** Values that are themselves ids are translated first, so a job can say {place: 'places.fennick'}. */
const settle = <T>(values: Readonly<Record<string, T>>): Record<string, T | string> =>
  Object.fromEntries(
    Object.entries(values).map(([k, v]) => [k, typeof v === 'string' && english.has(v) ? plain(v, {}) : v]),
  );

/** Unknown ids show as they are, which is ugly on purpose. */
const plain = (id: string, values: Values): string => {
  const m = message(id);
  if (m) return String(m.format(settle(values)));
  console.error(`No text for "${id}"`);
  return id;
};

/** A line whose id comes from the simulation. */
export const say = (id: string, values: Values = {}): string => shown(plain(id, values));

/** A line by its id. */
export const t = (id: MessageId, values: Values = {}): string => say(id, values);

/** A line with things other than words in it, such as a picture of a button. Returns the pieces in order. */
export const pieces = <T extends object>(
  id: MessageId,
  values: Readonly<Record<string, T>>,
): (string | T)[] =>
  message(id)
    ?.formatToParts<T>(values)
    .map((p) => (typeof p.value === 'string' ? shown(p.value) : p.value)) ?? [id];

export const number = (v: number, options: Intl.NumberFormatOptions = {}): string =>
  new Intl.NumberFormat(language.value === TEST_LANGUAGE ? 'en' : language.value, options).format(v);
