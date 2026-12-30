import { computed, effect, signal, type Signal } from '@preact/signals';
import { keyLayout, padLayout, type KeyLayout, type PadLayout } from '#input/bindings.ts';

/** What the player can change. Kept in the browser, apart from saved games, because it belongs to this screen. */
export interface SettingValues {
  /** How much work the picture may be. `auto` picks one for this machine. */
  quality: 'auto' | 'low' | 'medium' | 'high' | 'ultra';
  /** Text size. */
  text: 1 | 1.15 | 1.3;
  units: 'aviation' | 'metric';
  assist: 'full' | 'light' | 'raw';
  invertLook: boolean;
  /** Pull back to go nose up is normal. Some want it the other way round. */
  invertPitch: boolean;
  /** The player's own keys and buttons. Nothing in it means the usual ones. */
  keys: Partial<KeyLayout>;
  buttons: Partial<PadLayout>;
  /** Tilt with the right stick and look with the left one. */
  swapSticks: boolean;
  lookSpeed: number;
  shake: boolean;
  /** Smear what rushes past close by. */
  smear: boolean;
  rumble: boolean;
  volume: number;
  radioVolume: number;
  /** Show how fast the picture is drawn. */
  meter: boolean;
  language: string;
}

const DEFAULTS: SettingValues = {
  quality: 'auto',
  text: 1,
  units: 'aviation',
  assist: 'full',
  invertLook: false,
  invertPitch: false,
  keys: {},
  buttons: {},
  swapSticks: false,
  lookSpeed: 1,
  shake: true,
  smear: true,
  rumble: true,
  volume: 0.8,
  radioVolume: 0.9,
  meter: false,
  language: '',
};
const KEY = 'valley-lift.settings';

/** Storage can be switched off, as in some embedded pages. Then settings last until the page closes. */
const read = (): Partial<SettingValues> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SettingValues>;
  } catch {
    return {};
  }
};

export type Settings = { readonly [K in keyof SettingValues]: Signal<SettingValues[K]> };

const stored = read();
export const settings = Object.fromEntries(
  Object.entries(DEFAULTS).map(([k, normal]) => {
    const kept = stored[k as keyof SettingValues];
    return [k, signal(typeof kept === typeof normal ? kept : normal)];
  }),
) as unknown as Settings;

effect(() => {
  const now = Object.fromEntries(Object.entries(settings).map(([k, s]) => [k, s.value]));
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {
    // Nothing to do: see above.
  }
});

/** Which key and which button does what now. */
export const ownKeys = computed(() => keyLayout(settings.keys.value));
export const ownButtons = computed(() => padLayout(settings.buttons.value));
