import { approach, clamp, damp, stickCurve } from '#kernel/index.ts';
import {
  ACTIONS,
  BUTTONS,
  FIXED_BUTTONS,
  FIXED_KEYS,
  KEYS,
  PAD,
  type Action,
  type Axis,
  type KeyLayout,
  type KeyOwn,
  type PadButton,
  type PadLayout,
} from './bindings.ts';

/** What the player last touched. Prompts show its buttons. */
export type Device = 'pad' | 'keys' | 'touch';
/** Whose symbols are on the buttons. */
export type PadFamily = 'xbox' | 'playstation' | 'nintendo';

const DEAD = 0.12;
/** Seconds between repeats when a direction is held in a menu. */
const REPEAT = [0.42, 0.13] as const;
/** What the keys push down and up. */
const PUSH = {
  pitch: ['backward', 'forward'],
  roll: ['leanLeft', 'leanRight'],
  yaw: ['turnLeft', 'turnRight'],
  climb: ['descend', 'climb'],
} as const satisfies Partial<Record<Axis, readonly [KeyOwn, KeyOwn]>>;
/** A key or a button that somebody waits for. Keys by their code. */
export type Heard = { readonly key: string } | { readonly button: PadButton };

/** By maker number first. Sony's pads call themselves just "Wireless Controller", and Microsoft's "Xbox Wireless ...". */
export const family = (id: string): PadFamily => {
  if (/045e|xbox/i.test(id)) return 'xbox';
  if (/054c|playstation|dualsense|dualshock|^wireless controller/i.test(id)) return 'playstation';
  if (/057e|nintendo|joy-?con|pro controller/i.test(id)) return 'nintendo';
  return 'xbox';
};

/**
 * Reads every device and boils them down to six axes and a set of buttons. Whatever is pushed furthest wins, so you can
 * switch between controller, keyboard and touch in the middle of a flight.
 */
export class Input {
  readonly axes: Record<Axis, number> = { pitch: 0, roll: 0, yaw: 0, climb: 0, lookX: 0, lookY: 0 };
  /** Radians the view was dragged by mouse or finger since the last frame. */
  readonly drag = { x: 0, y: 0 };
  /** Set by the touch controls on the screen, -1 to 1. */
  readonly touch: Record<'pitch' | 'roll' | 'yaw' | 'climb', number> = {
    pitch: 0,
    roll: 0,
    yaw: 0,
    climb: 0,
  };
  device: Device;
  pads: PadFamily = 'xbox';
  /** The player may not want it. */
  rumbles = true;
  /** The player's own keys and buttons, and whether the sticks have changed places. */
  keys: KeyLayout = KEYS;
  buttons: PadLayout = BUTTONS;
  swapped = false;
  /** True while menus are open: keys and sticks move the choice, not the helicopter. */
  menu = false;

  readonly #down = new Set<Action>();
  readonly #before = new Set<Action>();
  readonly #fresh = new Set<Action>();
  readonly #keys = new Set<string>();
  readonly #tapped = new Set<string>();
  /** Buttons on the screen, pressed between two frames. */
  readonly #taps = new Set<Action>();
  /** Buttons on the screen that a finger rests on, and which finger. */
  readonly #fingers = new Map<number, Action>();
  readonly #soft: Record<'pitch' | 'roll' | 'yaw' | 'climb', number> = {
    pitch: 0,
    roll: 0,
    yaw: 0,
    climb: 0,
  };
  readonly #held = new Map<Action, number>();
  readonly #watch = new Set<(d: Device) => void>();
  readonly #element: HTMLElement;
  /** Buttons that have had their say already, until they are let go. */
  readonly #deaf = new Set<PadButton>();
  #ear: ((h: Heard) => void) | undefined;
  #pad: Gamepad | undefined;
  #dragging: number | undefined;

  constructor(element: HTMLElement) {
    this.#element = element;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', (e) => {
      if (this.#ear) {
        e.preventDefault();
        if (!e.repeat) this.#ear({ key: e.code });
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      if (this.#knows(e.code)) e.preventDefault();
      if (!e.repeat) {
        this.#keys.add(e.code);
        this.#tapped.add(e.code);
      }
      this.#use('keys');
    });
    addEventListener('keyup', (e) => this.#keys.delete(e.code));
    // A key let go in another window never tells us.
    addEventListener('blur', () => this.#keys.clear());
    element.addEventListener('pointerdown', (e) => {
      if (this.#dragging !== undefined) return;
      this.#dragging = e.pointerId;
      element.setPointerCapture(e.pointerId);
      this.#use(e.pointerType === 'touch' ? 'touch' : 'keys');
    });
    element.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.#dragging) return;
      const k = e.pointerType === 'touch' ? 0.0055 : 0.0042;
      this.drag.x += e.movementX * k;
      this.drag.y += e.movementY * k;
    });
    const drop = (e: PointerEvent): void => {
      if (e.pointerId === this.#dragging) this.#dragging = undefined;
    };
    element.addEventListener('pointerup', drop);
    element.addEventListener('pointercancel', drop);
    // Anywhere on the page, because a button may have gone from under the finger by then.
    for (const end of ['pointerup', 'pointercancel'] as const)
      addEventListener(end, (e) => this.#fingers.delete(e.pointerId), true);
    addEventListener('gamepadconnected', (e) => {
      this.pads = family(e.gamepad.id);
    });
  }

  onDevice(fn: (d: Device) => void): void {
    this.#watch.add(fn);
  }

  /** Buttons on the screen call this. A mouse can press those too, and that does not make it a phone. */
  tap(a: Action, touch = true): void {
    this.#taps.add(a);
    if (touch) this.#use('touch');
  }

  /** The same for a button that may be held: it counts as down until that finger is lifted. */
  press(a: Action, finger: number): void {
    this.tap(a);
    this.#fingers.set(finger, a);
  }

  touched(): void {
    this.#use('touch');
  }

  /**
   * Tells `fn` every key and button that is pressed from now on, and nobody else hears of them. For the screen where the
   * player chooses their own. Call what it returns when done.
   */
  listen(fn: (h: Heard) => void): () => void {
    this.#ear = fn;
    this.#hush();
    return () => {
      if (this.#ear === fn) this.#ear = undefined;
      // The button that was heard is still down, and means nothing else.
      this.#hush();
    };
  }

  /** True only on the frame it was pressed. */
  pressed(a: Action): boolean {
    return this.#fresh.has(a);
  }

  held(a: Action): boolean {
    return this.#down.has(a);
  }

  /** Buttons pressed this frame are used up, so one press does one thing. */
  take(a: Action): boolean {
    return this.#fresh.delete(a);
  }

  /** Reads the devices. Call once a frame, before anything looks at the results. */
  poll(dt: number): void {
    this.#pad = findPad();
    const pad = this.#pad;
    this.#before.clear();
    for (const a of this.#down) this.#before.add(a);
    this.#down.clear();
    for (const b of this.#deaf) if (!pad?.buttons[PAD[b]]?.pressed) this.#deaf.delete(b);
    const amount = (b: PadButton): number => (this.#deaf.has(b) ? 0 : (pad?.buttons[PAD[b]]?.value ?? 0));
    const button = (b: PadButton): boolean => !this.#deaf.has(b) && (pad?.buttons[PAD[b]]?.pressed ?? false);
    if (this.#ear) {
      this.#eavesdrop(button);
      return;
    }
    const [lx = 0, ly = 0, rx = 0, ry = 0] = pad?.axes ?? [];

    for (const a of ACTIONS) {
      const stick =
        this.menu &&
        ((a === 'up' && ly < -0.55) ||
          (a === 'down' && ly > 0.55) ||
          (a === 'left' && lx < -0.55) ||
          (a === 'right' && lx > 0.55));
      const key = this.#keysOf(a).some((k) => this.#keys.has(k) || this.#tapped.has(k));
      // In a menu the flying keys choose, and space says yes, as people expect.
      const also =
        this.menu &&
        ((a === 'up' && this.#keys.has('KeyW')) ||
          (a === 'down' && this.#keys.has('KeyS')) ||
          (a === 'left' && this.#keys.has('KeyA')) ||
          (a === 'right' && this.#keys.has('KeyD')) ||
          (a === 'confirm' && this.#tapped.has('Space')));
      const finger = [...this.#fingers.values()].includes(a);
      if (this.#buttonsOf(a).some(button) || stick || key || also || finger) this.#down.add(a);
      if (!this.#down.has(a)) this.#held.delete(a);
      else if (!this.#before.has(a)) {
        this.#fresh.add(a);
        this.#held.set(a, REPEAT[0]);
      } else if (this.menu && (a === 'up' || a === 'down' || a === 'left' || a === 'right')) {
        const wait = (this.#held.get(a) ?? 0) - dt;
        if (wait <= 0) this.#fresh.add(a);
        this.#held.set(a, wait <= 0 ? REPEAT[1] : wait);
      }
    }
    this.#tapped.clear();
    for (const a of this.#taps) this.#fresh.add(a);
    this.#taps.clear();
    if (
      pad &&
      (pad.buttons.some((b) => b.pressed || b.value > 0.2) ||
        pad.axes.slice(0, 4).some((v) => Math.abs(v) > 0.3))
    ) {
      this.pads = family(pad.id);
      this.#use('pad');
    }

    const { axes } = this;
    const [tx, ty] = this.swapped ? stick2(rx, ry) : stick2(lx, ly);
    const [vx, vy] = this.swapped ? stick2(lx, ly) : stick2(rx, ry);
    const squeeze = (list: readonly PadButton[]): number =>
      stickCurve(Math.max(...list.map(amount)), 0.04, 1.35);
    const own = this.buttons;
    const wantPad = {
      pitch: -ty,
      roll: tx,
      yaw: squeeze(own.turnRight) - squeeze(own.turnLeft),
      climb: squeeze(own.climb) - squeeze(own.descend),
    };
    const triggers = (list: readonly PadButton[]): boolean => list.some((b) => b === 'lt' || b === 'rt');
    const sudden = {
      pitch: false,
      roll: false,
      yaw: !triggers([...own.turnLeft, ...own.turnRight]),
      climb: !triggers([...own.climb, ...own.descend]),
    };
    for (const a of ['pitch', 'roll', 'yaw', 'climb'] as const) {
      const [less, more] = PUSH[a];
      const on = (what: KeyOwn): number => (this.keys[what].some((k) => this.#keys.has(k)) ? 1 : 0);
      const key = this.menu ? 0 : on(more) - on(less);
      // A key is all or nothing, so ease it in. A quick tap is a small push, as with a stick.
      const quick = key === 0 ? 5.5 : Math.sign(key) === -Math.sign(this.#soft[a]) ? 8 : 2.6;
      this.#soft[a] = approach(this.#soft[a], key, quick * dt);
      const push = this.menu ? 0 : wantPad[a];
      const options = [push, this.#soft[a], this.menu ? 0 : this.touch[a]];
      const best = options.reduce((m, v) => (Math.abs(v) > Math.abs(m) ? v : m), 0);
      // Buttons are switches too. The nose should not start to turn all at once.
      axes[a] = best === push && sudden[a] ? damp(axes[a], best, 9, dt) : best;
      if (Math.abs(axes[a]) < 0.004) axes[a] = 0;
      axes[a] = clamp(axes[a], -1, 1);
    }
    axes.lookX = this.menu ? 0 : vx;
    axes.lookY = this.menu ? 0 : vy;
  }

  /** Forgets this frame's presses and drags. Call once a frame, after everything has looked. */
  settle(): void {
    this.#fresh.clear();
    this.drag.x = this.drag.y = 0;
  }

  /** Shakes the controller. Both are 0 to 1: the heavy motor and the light one. */
  rumble(heavy: number, light: number, ms: number): void {
    if (this.device !== 'pad' || !this.rumbles) return;
    const motor = this.#pad?.vibrationActuator;
    // Not every browser has it, and a refused rumble is nothing to report.
    motor
      ?.playEffect('dual-rumble', {
        duration: ms,
        strongMagnitude: clamp(heavy, 0, 1),
        weakMagnitude: clamp(light, 0, 1),
      })
      .catch(() => undefined);
  }

  /** The element that takes drags, for tests. */
  get element(): HTMLElement {
    return this.#element;
  }

  #keysOf(a: Action): readonly string[] {
    return a in FIXED_KEYS ? FIXED_KEYS[a as keyof typeof FIXED_KEYS] : this.keys[a as KeyOwn];
  }

  #buttonsOf(a: Action): readonly PadButton[] {
    return a in FIXED_BUTTONS
      ? [FIXED_BUTTONS[a as keyof typeof FIXED_BUTTONS]]
      : this.buttons[a as keyof PadLayout];
  }

  /** Whether the browser should keep its hands off this key. */
  #knows(code: string): boolean {
    // Space says yes in a menu, and the browser would say it a second time.
    if (this.menu && code === 'Space') return true;
    return [FIXED_KEYS, this.keys].some((all) => Object.values(all).some((list) => list.includes(code)));
  }

  /** Whatever is held down now does nothing until it is let go and pressed again. */
  #hush(): void {
    for (const b of Object.keys(PAD) as PadButton[])
      if (this.#pad?.buttons[PAD[b]]?.pressed) this.#deaf.add(b);
    this.#keys.clear();
    this.#tapped.clear();
    this.#taps.clear();
    this.#down.clear();
    this.#fresh.clear();
  }

  /** One at a time: which button somebody who waits for one gets to hear. */
  #eavesdrop(button: (b: PadButton) => boolean): void {
    const b = (Object.keys(PAD) as PadButton[]).find(button);
    if (!b) return;
    this.#deaf.add(b);
    this.#ear?.({ button: b });
  }

  #use(d: Device): void {
    if (this.device === d) return;
    this.device = d;
    for (const fn of this.#watch) fn(d);
  }
}

const typing = (e: KeyboardEvent): boolean =>
  e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

const findPad = (): Gamepad | undefined => {
  // Some embedded pages may not look at controllers. Then this throws, and there is no controller.
  try {
    const all = navigator.getGamepads().filter((p) => p !== null && p.connected);
    return all.find((p) => p?.mapping === 'standard') ?? all[0] ?? undefined;
  } catch {
    return undefined;
  }
};

/** A round dead zone, then gentle near the middle for hovering and full at the edge. */
const stick2 = (x: number, y: number): readonly [number, number] => {
  const r = Math.hypot(x, y);
  if (r < DEAD) return [0, 0];
  const k = stickCurve(Math.min(r, 1), DEAD, 1.55) / r;
  return [x * k, y * k];
};
