import type { Signal } from '@preact/signals';
import type { JSX } from 'preact';
import type { MessageId } from '#text/messages.ts';
import { language, languages, number, setLanguage, t } from '#text/text.ts';
import { device } from '../device.ts';
import { Glyph, type GlyphName } from '../glyph.tsx';
import { Item, Legend, Menu } from '../menu.tsx';
import { closeDialog, openDialog } from '../screens.ts';
import { settings } from '../settings.ts';
import { OWN } from './own.tsx';

/** The next choice in a row, going round at the ends. */
const step = <T,>(s: Signal<T>, choices: readonly T[], by: number): void => {
  const at = Math.max(0, choices.indexOf(s.value));
  s.value = choices[(at + by + choices.length) % choices.length]!;
};
const slide = (s: Signal<number>, by: number, lo: number, hi: number, by1: number): void => {
  s.value = Math.min(hi, Math.max(lo, Math.round((s.value + by * by1) * 100) / 100));
};

const Toggle = ({ label, of }: { label: MessageId; of: Signal<boolean> }): JSX.Element => (
  <Item onChange={() => (of.value = !of.value)} value={t(of.value ? 'ui.on' : 'ui.off')}>
    {t(label)}
  </Item>
);
const Slider = ({
  label,
  of,
  hi = 1,
}: {
  label: MessageId;
  of: Signal<number>;
  hi?: number;
}): JSX.Element => (
  <Item onChange={(by) => slide(of, by, 0, hi, 0.1)} value={number(of.value, { style: 'percent' })}>
    {t(label)}
  </Item>
);

/** The way to the player's own buttons. A phone has none. */
const OwnItem = (): JSX.Element | null =>
  device.value === 'touch' ? null : (
    <Item onPick={() => openDialog(OWN, true)} value="…">
      {t(device.value === 'pad' ? 'ui.own' : 'ui.own.keys')}
    </Item>
  );

const back = (): void => closeDialog('options');

export const Options = (): JSX.Element => {
  const { quality, assist, text, units, lookSpeed } = settings;
  const spoken = languages();
  return (
    <Menu class="panel options" onBack={back} label={t('ui.options')}>
      <h2>{t('ui.options')}</h2>
      <div class="columns">
        <div>
          <Item
            first
            onChange={(by) => step(assist, ['full', 'light', 'raw'] as const, by)}
            value={t(`ui.option.assist.${assist.value}`)}
          >
            {t('ui.option.assist')}
            <small>{t(`ui.option.assist.${assist.value}.note`)}</small>
          </Item>
          <OwnItem />
          <Toggle label="ui.option.invertPitch" of={settings.invertPitch} />
          <Toggle label="ui.option.invertLook" of={settings.invertLook} />
          <Item
            onChange={(by) => slide(lookSpeed, by, 0.4, 2, 0.2)}
            value={number(lookSpeed.value, { style: 'percent' })}
          >
            {t('ui.option.lookSpeed')}
          </Item>
          <Toggle label="ui.option.rumble" of={settings.rumble} />
          <Toggle label="ui.option.shake" of={settings.shake} />
          <Toggle label="ui.option.smear" of={settings.smear} />
        </div>
        <div>
          <Item
            onChange={(by) => step(quality, ['auto', 'low', 'medium', 'high', 'ultra'] as const, by)}
            value={t(`ui.option.quality.${quality.value}`)}
          >
            {t('ui.option.quality')}
            <small>{t('ui.option.quality.note')}</small>
          </Item>
          <Item
            onChange={(by) => step(text, [1, 1.15, 1.3] as const, by)}
            value={number(text.value, { style: 'percent' })}
          >
            {t('ui.option.text')}
          </Item>
          <Item
            onChange={(by) => step(units, ['aviation', 'metric'] as const, by)}
            value={t(`ui.option.units.${units.value}`)}
          >
            {t('ui.option.units')}
          </Item>
          <Slider label="ui.option.volume" of={settings.volume} />
          <Slider label="ui.option.radioVolume" of={settings.radioVolume} />
          <Toggle label="ui.option.meter" of={settings.meter} />
          {spoken.length > 1 && (
            <Item
              onChange={(by) => {
                const at = spoken.findIndex((l) => l.id === language.value);
                const next = spoken[(Math.max(0, at) + by + spoken.length) % spoken.length]!;
                settings.language.value = next.id;
                void setLanguage(next.id);
              }}
              value={spoken.find((l) => l.id === language.value)?.name ?? language.value}
            >
              {t('ui.option.language')}
            </Item>
          )}
        </div>
      </div>
      <Item onPick={back} class="last">
        {t('ui.back')}
      </Item>
      <Legend items={[['back', 'ui.back']]} />
    </Menu>
  );
};

const HELP: readonly (readonly [GlyphName, MessageId])[] = [
  ['tilt', 'ui.control.tilt'],
  ['climb', 'ui.control.climb'],
  ['descend', 'ui.control.descend'],
  ['yaw', 'ui.control.yaw'],
  ['look', 'ui.control.look'],
  ['engine', 'ui.control.engine'],
  ['view', 'ui.control.view'],
  ['lamp', 'ui.control.lamp'],
  ['rest', 'ui.control.rest'],
  ['tune', 'ui.control.tune'],
  ['drop', 'ui.control.drop'],
  ['job', 'ui.control.job'],
  ['map', 'ui.control.map'],
  ['pause', 'ui.control.pause'],
];

export const Controls = (): JSX.Element => {
  const close = (): void => closeDialog('controls');
  return (
    <Menu class="panel controls" onBack={close} label={t('ui.controls')}>
      <h2>
        {t('ui.controls')}
        <small>{t(`ui.device.${device.value}`)}</small>
      </h2>
      <dl>
        {HELP.map(([glyph, label]) => (
          <div key={glyph}>
            <dt>
              <Glyph name={glyph} />
            </dt>
            <dd>{t(label)}</dd>
          </div>
        ))}
      </dl>
      <OwnItem />
      <Item first onPick={close} class="last">
        {t('ui.back')}
      </Item>
    </Menu>
  );
};
