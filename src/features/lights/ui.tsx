import { signal } from '@preact/signals';
import { Fragment } from 'preact';
import { isDark } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { pieces } from '#text/text.ts';
import { defineUi } from '#ui/feature.ts';
import { Glyph } from '#ui/glyph.tsx';
import { Round } from '#ui/touch.tsx';
import './api.ts';

/** Seconds the hint stays. */
const STAYS = 6;

/** Which button is the light's: once, the first time it goes on by itself. A phone gets a button as long as it is dark. */
export default defineUi({
  id: 'lights',
  order: 60,
  create(ctx) {
    const useful = signal(false);
    const hint = signal(false);
    let told = false;
    let left = 0;
    return {
      slots: {
        buttons: () => (useful.value ? <Round action="lamp" input={ctx.input} /> : null),
        hints: () =>
          hint.value ? (
            <div class="hint" role="status">
              {pieces('lights.hint', { lamp: <Glyph name="lamp" /> }).map((p, i) => (
                <Fragment key={i}>{p}</Fragment>
              ))}
            </div>
          ) : null,
      },
      event(e) {
        if (e.type !== 'lights:switched' || told) return;
        // Whoever has found the button needs no hint any more.
        told = true;
        if (!e.data.on || e.data.craft !== playerCraft(ctx.sim.world)?.entity) return;
        hint.value = true;
        left = STAYS;
      },
      frame({ dt, world }) {
        const craft = playerCraft(world)?.craft;
        useful.value = isDark(world) && craft?.wrecked === false;
        left -= dt;
        if (left <= 0 || craft?.wrecked) hint.value = false;
      },
      reset() {
        hint.value = false;
      },
    };
  },
});
