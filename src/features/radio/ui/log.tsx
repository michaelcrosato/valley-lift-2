import type { JSX } from 'preact';
import { say, t } from '#text/text.ts';
import type { UiContext } from '#ui/feature.ts';
import { Item, Legend, Menu, Pages } from '#ui/menu.tsx';
import { closeDialog } from '#ui/screens.ts';
import { SPEAKERS } from '../api.ts';
import { air } from './shared.ts';

/** What was said on the radio, to read in peace. Lines come while somebody is busy landing. */
export const logScreen = (ctx: UiContext, id: string) => (): JSX.Element => {
  const close = (): void => closeDialog(id);
  return (
    <Menu class="panel radio-log" onBack={close} label={t('radio.log')}>
      <h2>{t('radio.log')}</h2>
      <Pages from="end">
        <dl>
          {air.heard.value.map((h) => (
            <div key={h.key} class={h.who === undefined ? 'own' : undefined}>
              <dt>
                {h.who === undefined ? t('radio.log.you') : say(ctx.sim.world.define(SPEAKERS, h.who).name)}
              </dt>
              <dd>{say(h.line, h.params)}</dd>
            </div>
          ))}
        </dl>
      </Pages>
      <Item first onPick={close} class="last">
        {t('ui.back')}
      </Item>
      <Legend items={[['back', 'ui.back']]} />
    </Menu>
  );
};
