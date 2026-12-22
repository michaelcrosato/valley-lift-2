import { signal } from '@preact/signals';
import type { Device, Input, PadFamily } from '#input/input.ts';

/** What the player is holding, so prompts show the right buttons. */
export const device = signal<Device>('keys');
export const padFamily = signal<PadFamily>('xbox');
/** Letters on this keyboard, by where the key is. Missing where the browser will not say. */
export const keyLetters = signal<ReadonlyMap<string, string>>(new Map());

interface KeyboardMap {
  getLayoutMap?(): Promise<ReadonlyMap<string, string>>;
}

export const watchDevice = (input: Input): void => {
  const update = (): void => {
    device.value = input.device;
    padFamily.value = input.pads;
  };
  update();
  input.onDevice(update);
  const { keyboard } = navigator as Navigator & { keyboard?: KeyboardMap };
  void keyboard
    ?.getLayoutMap?.()
    .then((m) => (keyLetters.value = m))
    .catch(() => undefined);
};
