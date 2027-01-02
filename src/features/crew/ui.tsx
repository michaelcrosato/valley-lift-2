import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { defineUi } from '#ui/feature.ts';
import { Item } from '#ui/menu.tsx';
import { closeDialog } from '#ui/screens.ts';
import { t } from '#text/text.ts';
import { Crew } from './api.ts';
import { written } from './ui/words.ts';
import './ui.css';

/** Seconds a word stays up, if no other follows. */
const STAYS = 1.5;
/** These are no directions but warnings, and look like it. */
const WARNS: ReadonlySet<string> = new Set([
  'crew.call.blades',
  'crew.call.tail',
  'crew.call.wires',
  'crew.call.slower',
  'crew.call.slope',
]);

/** What he calls out from the door, written over the picture of the ground below, for whoever plays without sound. */
export default defineUi({
  id: 'crew',
  create(ctx) {
    const call = signal<{ readonly key: number; readonly text: string; readonly warns: boolean } | undefined>(
      undefined,
    );
    const hired = signal<'along' | 'stays' | undefined>(undefined);
    let left = 0;
    let key = 0;

    const Word = (): JSX.Element | null =>
      call.value ? (
        <p key={call.value.key} class={call.value.warns ? 'lookout warns' : 'lookout'} aria-hidden="true">
          {call.value.text}
        </p>
      ) : null;

    const Along = (): JSX.Element | null =>
      hired.value ? (
        <Item
          onPick={() => {
            ctx.sim.send('crew:along', { along: hired.value === 'stays' });
            closeDialog('pause');
          }}
        >
          {t(hired.value === 'stays' ? 'crew.come' : 'crew.stay')}
        </Item>
      ) : null;

    return {
      slots: { aid: Word },
      pause: Along,
      reset() {
        call.value = undefined;
      },
      event(e) {
        if (e.type !== 'crew:call') return;
        left = STAYS;
        call.value = { key: ++key, text: written(e.data), warns: WARNS.has(e.data.say) };
      },
      frame({ dt, world }) {
        const s = world.state(Crew);
        hired.value = s.hired ? (s.stays ? 'stays' : 'along') : undefined;
        if (!call.value) return;
        left -= dt;
        if (left <= 0) call.value = undefined;
      },
    };
  },
});
