import { signal } from '@preact/signals';
import { t } from '#text/text.ts';
import { device } from '#ui/device.ts';
import { defineUi } from '#ui/feature.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Person } from '#features/people/api.ts';
import { Glyph } from '#ui/glyph.tsx';
import { RECOVERY } from './api.ts';
import { Aftermath } from './crash.ts';
import './ui.css';

/** Seconds the picture takes to come back after the way home. The style sheet has the same number. */
const DARK = 2;

export default defineUi({
  id: 'player',
  create({ input }) {
    const down = signal(false);
    /** Passengers in the wreck. */
    const others = signal(0);
    const aftermath = new Aftermath();
    /** Seconds since she was brought home. Nobody sees how: it goes dark, and then she stands on her pad. */
    let since = DARK;
    const dark = signal(false);
    const Wreck = () =>
      dark.value ? (
        <div class="dark" />
      ) : down.value ? (
        <div class="wreck" role="alertdialog">
          <h2>{t('player.crash.title')}</h2>
          <p>{t('player.crash.body', { cost: RECOVERY, others: others.value })}</p>
          <button type="button" onClick={() => input.tap('confirm', false)}>
            {device.value !== 'touch' && <Glyph name="confirm" />}
            {t('player.crash.go')}
          </button>
        </div>
      ) : null;
    return {
      slots: { world: Wreck },
      event(e) {
        if (e.type === 'player:ready' && e.data.again) since = 0;
      },
      reset() {
        since = DARK;
      },
      frame({ dt, world }) {
        const over = aftermath.over(dt, world);
        if (over && !down.value) {
          const { entity } = playerCraft(world)!;
          others.value = [...world.query(Person)].filter(([, p]) => p.aboard?.craft === entity).length;
        }
        down.value = over;
        since += dt;
        dark.value = since < DARK;
      },
    };
  },
});
