/** What a player can ask for. Sticks and triggers are axes from -1 to 1. Everything else is pressed or not. */
export const AXES = ['pitch', 'roll', 'yaw', 'climb', 'lookX', 'lookY'] as const;
export type Axis = (typeof AXES)[number];

export const ACTIONS = [
  'engine',
  'view',
  'pause',
  'confirm',
  'back',
  'job',
  'up',
  'down',
  'left',
  'right',
  'recentre',
  'lamp',
  'rest',
  'tune',
  'drop',
  'map',
  'first',
  'second',
] as const;
export type Action = (typeof ACTIONS)[number];

/** Numbers of the standard gamepad layout. */
export const PAD = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  lb: 4,
  rb: 5,
  lt: 6,
  rt: 7,
  select: 8,
  start: 9,
  ls: 10,
  rs: 11,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;
export type PadButton = keyof typeof PAD;

/**
 * These two sets never change, so that nobody can lock themselves out of a menu. While flying, the cross and the arrows are
 * free for the player's own, because only menus use them.
 */
export type FixedAction =
  | 'confirm'
  | 'back'
  | 'pause'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  // On the pad an answer on the radio is given with the button that says yes or no in a menu.
  | 'first'
  | 'second';
export const FIXED_BUTTONS: Record<FixedAction, PadButton> = {
  confirm: 'a',
  back: 'b',
  pause: 'start',
  up: 'up',
  down: 'down',
  left: 'left',
  right: 'right',
  first: 'a',
  second: 'b',
};
/** Keys by where they are on the board, not by the letter on them, so they stay put on every layout. */
export const FIXED_KEYS: Record<Exclude<FixedAction, 'first' | 'second'>, readonly string[]> = {
  confirm: ['Enter', 'NumpadEnter'],
  back: ['Backspace'],
  pause: ['Escape', 'KeyP'],
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
};

/** What a player can give another button. The sticks can only change places. */
export const PAD_OWN = [
  'climb',
  'descend',
  'turnLeft',
  'turnRight',
  'engine',
  'view',
  'recentre',
  'lamp',
  'rest',
  'tune',
  'drop',
  'job',
  'map',
] as const;
/** The same for the keyboard, which has no sticks. */
export const KEYS_OWN = [
  'forward',
  'backward',
  'leanLeft',
  'leanRight',
  ...PAD_OWN,
  'first',
  'second',
] as const;
export type PadOwn = (typeof PAD_OWN)[number];
export type KeyOwn = (typeof KEYS_OWN)[number];

/** What does what. The first of each is the one that hints show. Never empty, and nothing is in it twice. */
export type Layout<T extends string, B extends string> = Readonly<Record<T, readonly B[]>>;
export type PadLayout = Layout<PadOwn, PadButton>;
export type KeyLayout = Layout<KeyOwn, string>;

export const BUTTONS: PadLayout = {
  climb: ['rt'],
  descend: ['lt'],
  turnLeft: ['lb'],
  turnRight: ['rb'],
  engine: ['x'],
  view: ['y'],
  recentre: ['rs'],
  lamp: ['down'],
  rest: ['up'],
  tune: ['ls'],
  drop: ['left'],
  job: ['select'],
  map: ['right'],
};
export const KEYS: KeyLayout = {
  forward: ['KeyW'],
  backward: ['KeyS'],
  leanLeft: ['KeyA'],
  leanRight: ['KeyD'],
  climb: ['Space', 'ArrowUp'],
  descend: ['ShiftLeft', 'ShiftRight', 'KeyC', 'ArrowDown'],
  turnLeft: ['KeyQ', 'ArrowLeft'],
  turnRight: ['KeyE', 'ArrowRight'],
  engine: ['KeyR'],
  view: ['KeyV'],
  recentre: ['KeyX'],
  lamp: ['KeyL'],
  rest: ['KeyT'],
  tune: ['KeyG'],
  drop: ['KeyF'],
  job: ['Tab'],
  map: ['KeyM'],
  first: ['Digit1', 'Numpad1'],
  second: ['Digit2', 'Numpad2'],
};

/** Buttons that always mean the same. The browser and the system keep some keys for themselves. */
export const mayButton = (b: unknown): b is PadButton =>
  typeof b === 'string' && b in PAD && b !== 'a' && b !== 'b' && b !== 'start';
export const mayKey = (code: unknown): code is string =>
  typeof code === 'string' &&
  /^[A-Z]\w+$/.test(code) &&
  !/^(Escape|Enter|NumpadEnter|Backspace|KeyP|(Control|Alt|Meta|OS)\w*|F\d+|Fn|CapsLock|Unidentified)$/.test(
    code,
  );

const table = <T extends string, B>(rows: Iterable<readonly [T, readonly B[]]>): Record<T, readonly B[]> => {
  const all: Partial<Record<T, readonly B[]>> = {};
  for (const [t, list] of rows) all[t] = list;
  return all as Record<T, readonly B[]>;
};

/** Gives something a button. Whatever had it before gets the old one in return, unless it has another left. */
export const assign = <T extends string, B extends string>(
  layout: Layout<T, B>,
  what: NoInfer<T>,
  button: NoInfer<B>,
): Layout<T, B> => {
  const [old = button, ...others] = layout[what];
  const rows = Object.entries(layout) as [T, readonly B[]][];
  return table(
    rows.map(([t, mine]): [T, readonly B[]] => {
      if (t === what) return [t, [button, ...others.filter((b) => b !== button)]];
      const left = mine.filter((b) => b !== button);
      return [t, left.length > 0 ? left : [old]];
    }),
  );
};

/**
 * Makes a layout of what was kept in the browser, whatever that is: from another version, or edited by hand. Something
 * that is missing there gets its usual button, or one that nothing else has.
 */
export const readLayout = <T extends string, B extends string>(
  usual: Layout<T, B>,
  kept: unknown,
  may: (b: unknown) => b is B,
  spare: readonly B[],
): Layout<T, B> => {
  const mine = (typeof kept === 'object' && kept !== null ? kept : {}) as Partial<Record<T, unknown>>;
  const taken = new Set<B>();
  const claim = (list: unknown): B[] => {
    const free = (Array.isArray(list) ? (list as unknown[]) : []).filter(may).filter((b) => !taken.has(b));
    const once = [...new Set(free)];
    for (const b of once) taken.add(b);
    return once;
  };
  const things = Object.keys(usual) as T[];
  const out = new Map(things.map((t) => [t, claim(mine[t])]));
  for (const t of things) if (out.get(t)!.length === 0) out.set(t, claim(usual[t]));
  for (const t of things)
    if (out.get(t)!.length === 0) out.set(t, claim(spare.filter((b) => !taken.has(b)).slice(0, 1)));
  // Somebody who gave one thing nearly every button left none for the rest.
  return [...out.values()].some((list) => list.length === 0) ? usual : table(out);
};

const LETTERS = Array.from('ABCDEFGHIJKLMNOQRSTUVWXYZ', (l) => `Key${l}`);
export const padLayout = (kept: unknown): PadLayout =>
  readLayout(BUTTONS, kept, mayButton, (Object.keys(PAD) as PadButton[]).filter(mayButton));
export const keyLayout = (kept: unknown): KeyLayout => readLayout(KEYS, kept, mayKey, LETTERS);
