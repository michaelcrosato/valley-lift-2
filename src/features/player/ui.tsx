import { signal } from '@preact/signals';
import { playerCraft } from '#features/flight/api.ts';
import { t } from '#text/text.ts';
import { device } from '#ui/device.ts';
import { defineUi } from '#ui/feature.ts';
import { Glyph } from '#ui/glyph.tsx';
import { RECOVERY } from './api.ts';
import { WAIT } from './crash.ts';
import './ui.css';

export default defineUi({
  id: 'player',
  create({ input }) {
    const down = signal(false);
    const Wreck = () =>
      down.value ? (
        <div class="wreck" role="alertdialog">
          <h2>{t('player.crash.title')}</h2>
          <p>{t('player.crash.body', { cost: RECOVERY })}</p>
          <button type="button" onClick={() => input.tap('confirm', false)}>
            {device.value !== 'touch' && <Glyph name="confirm" />}
            {t('player.crash.go')}
          </button>
        </div>
      ) : null;
    return {
      slots: { world: Wreck },
      frame({ world }) {
        const craft = playerCraft(world)?.craft;
        down.value = craft?.wrecked === true && craft.since > WAIT;
      },
    };
  },
});
