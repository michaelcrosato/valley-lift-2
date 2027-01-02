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
  'drop',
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

export const PAD_BUTTONS: Record<Action, PadButton> = {
  confirm: 'a',
  back: 'b',
  engine: 'x',
  view: 'y',
  pause: 'start',
  job: 'select',
  up: 'up',
  down: 'down',
  left: 'left',
  right: 'right',
  recentre: 'rs',
  // Only menus use the cross, so it is free while flying.
  lamp: 'down',
  rest: 'up',
  drop: 'left',
  first: 'a',
  second: 'b',
};

/** Keys by where they are on the board, not by the letter on them, so they stay put on every layout. */
export const KEYS: Record<Action, readonly string[]> = {
  confirm: ['Enter', 'NumpadEnter'],
  back: ['Backspace'],
  engine: ['KeyR'],
  view: ['KeyV'],
  pause: ['Escape', 'KeyP'],
  job: ['Tab'],
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  recentre: ['KeyX'],
  lamp: ['KeyL'],
  rest: ['KeyT'],
  drop: ['KeyF'],
  first: ['Digit1', 'Numpad1'],
  second: ['Digit2', 'Numpad2'],
};

/** Keys that push an axis down and up. */
export const KEY_AXES: Partial<Record<Axis, readonly [readonly string[], readonly string[]]>> = {
  pitch: [['KeyS'], ['KeyW']],
  roll: [['KeyA'], ['KeyD']],
  yaw: [
    ['KeyQ', 'ArrowLeft'],
    ['KeyE', 'ArrowRight'],
  ],
  climb: [
    ['ShiftLeft', 'ShiftRight', 'KeyC', 'ArrowDown'],
    ['Space', 'ArrowUp'],
  ],
};
