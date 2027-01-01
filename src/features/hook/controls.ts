import { mine, playerCraft } from '#features/flight/api.ts';
import { defineControls } from '#input/feature.ts';
import { loadOf, LOADS } from './api.ts';
import { letting } from './ui/shared.ts';

/** With no more air than this under a load, letting go breaks nothing, and one press is enough. Metres. */
const LOW = 0.6;
/** Seconds the button is held from higher up. Nobody should drop anything by mistake. */
const HOLDS = 0.8;
/** Seconds the words about that stay after a press that was too short. */
const SAYS = 2.5;

export default defineControls({
  id: 'hook',
  create() {
    /** Seconds the button has been held, while a load hangs in the air. */
    let held: number | undefined;
    let says = 0;
    /** It was put down somewhere and is still on the hook. */
    let stands = false;
    const forget = (): void => {
      held = undefined;
      says = 0;
      stands = false;
      letting.value = undefined;
    };
    return {
      frame({ dt, sim, world, input }) {
        const p = playerCraft(world);
        const load = p && loadOf(world, p.entity);
        if (!load) {
          forget();
          return;
        }
        const open = (): void => {
          sim.send('hook:free', {});
          forget();
        };
        const why = world.define(LOADS, load.slung.kind).keeps?.(world, load.entity);
        if (why !== undefined) {
          // Pressing does nothing but ask, and the answer stands there for a while.
          if (input.take('drop')) {
            sim.send('hook:free', {});
            says = SAYS;
          }
          says = Math.max(0, says - dt);
          held = undefined;
          letting.value = says > 0 ? { how: 'kept', share: 0, why } : undefined;
          return;
        }
        const safe = load.slung.low < LOW;
        if (input.take('drop')) {
          if (safe) {
            open();
            return;
          }
          held = 0;
        }
        if (held !== undefined) {
          if (!input.held('drop')) held = undefined;
          else if ((held += dt) >= HOLDS) {
            open();
            return;
          }
          says = SAYS;
        }
        says = Math.max(0, says - dt);
        if (stands && safe) letting.value = { how: 'now', share: 0 };
        else if (says > 0) letting.value = { how: 'hold', share: Math.min(1, (held ?? 0) / HOLDS) };
        else letting.value = undefined;
      },
      event(e, input, world) {
        if (e.type === 'hook:set') stands = true;
        else if (e.type === 'hook:lifted') stands = false;
        else if (e.type === 'hook:taut' && mine(world, e.data))
          input.rumble(Math.min(0.7, 0.2 + 0.35 * e.data.speed), 0.15, 130);
        else if (e.type === 'hook:freed' && mine(world, e.data))
          if (e.data.how === 'hand') input.rumble(0.55, 0.6, 130);
          else input.rumble(1, 0.8, 320);
      },
      reset: forget,
    };
  },
});
