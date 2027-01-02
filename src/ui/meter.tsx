import type { JSX } from 'preact';
import { number, t } from '#text/text.ts';
import { measured } from './measured.ts';
import { settings } from './settings.ts';

/** One line along the bottom edge, for anyone who wants to know, or to tell us how it runs. */
export const Meter = (): JSX.Element | null => {
  const m = measured.value;
  if (!settings.meter.value || !m) return null;
  return (
    <div class="meter">
      {t('ui.meter', {
        fps: number(m.fps, { maximumFractionDigits: 0 }),
        gpu: m.gpu === undefined ? '–' : number(m.gpu, { maximumFractionDigits: 1 }),
        size: `${m.width} × ${m.height}`,
        quality: t(`ui.option.quality.${m.quality}`),
      })}{' '}
      <bdi>{m.driver}</bdi>
    </div>
  );
};
