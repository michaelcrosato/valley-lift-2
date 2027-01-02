/** Everything on the screen that something floating over the valley should not lie on. */
const TAKEN = '.hud > .slot:not(.world) > *, .foot .slot > *, .rounds';
/** Milliseconds before looking again. Asking the page where things are is not free. */
const FRESH = 300;

let boxes: DOMRect[] = [];
let looked = -Infinity;

/** Whether a rectangle of the window has nothing in it, in CSS pixels. */
export const isFree = (left: number, top: number, right: number, bottom: number): boolean => {
  const now = performance.now();
  if (now - looked > FRESH) {
    looked = now;
    boxes = [...document.querySelectorAll(TAKEN)].map((e) => e.getBoundingClientRect());
  }
  return boxes.every(
    (b) => b.width === 0 || b.left > right || b.right < left || b.top > bottom || b.bottom < top,
  );
};
