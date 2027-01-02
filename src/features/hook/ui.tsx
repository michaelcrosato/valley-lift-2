import { signal } from '@preact/signals';
import { Fragment } from 'preact';
import { playerCraft } from '#features/flight/api.ts';
import { pieces, say } from '#text/text.ts';
import { defineUi } from '#ui/feature.ts';
import { Glyph } from '#ui/glyph.tsx';
import { Round } from '#ui/touch.tsx';
import { loadOf } from './api.ts';
import { letting } from './ui/shared.ts';
import './ui.css';

/** Which button opens the hook, whenever that is worth knowing. A phone has it as long as something hangs there. */
export default defineUi({
  id: 'hook',
  order: 55,
  create(ctx) {
    const full = signal(false);
    return {
      slots: {
        buttons: () => (full.value ? <Round action="drop" input={ctx.input} /> : null),
        hints: () => {
          const l = letting.value;
          if (!l) return null;
          if (l.why !== undefined)
            return (
              <div class="hint" role="status">
                {say(l.why)}
              </div>
            );
          const button = (
            <span class="fills" style={{ '--share': l.share }}>
              <Glyph name="drop" />
            </span>
          );
          return (
            <div class="hint" role="status">
              {pieces(l.how === 'now' ? 'hook.let' : 'hook.hold', { drop: button }).map((p, i) => (
                <Fragment key={i}>{p}</Fragment>
              ))}
            </div>
          );
        },
      },
      frame({ world }) {
        const p = playerCraft(world);
        full.value = p !== undefined && loadOf(world, p.entity) !== undefined;
      },
    };
  },
});
