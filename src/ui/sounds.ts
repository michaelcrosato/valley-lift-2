/** Small sounds the menus make. The sound host plays them, so the screens need not know how. */
export type UiSound = 'move' | 'change' | 'yes' | 'no';

const listeners = new Set<(s: UiSound) => void>();
export const onUiSound = (fn: (s: UiSound) => void): void => void listeners.add(fn);
export const uiSound = (s: UiSound): void => {
  for (const fn of listeners) fn(s);
};
