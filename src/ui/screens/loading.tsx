import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { t } from '#text/text.ts';

export const loaded = signal(0);
/** Set when it cannot start. */
export const trouble = signal<'webgl' | 'other' | undefined>(undefined);

export const LoadingScreen = (): JSX.Element => (
  <div class="loading">
    <h1>{t('ui.name')}</h1>
    {trouble.value ? (
      <div class="trouble" role="alert">
        <h2>{t('ui.failed')}</h2>
        <p>{t(trouble.value === 'webgl' ? 'ui.failed.webgl' : 'ui.failed.other')}</p>
      </div>
    ) : (
      <div
        class="bar"
        role="progressbar"
        aria-label={t('ui.loading')}
        aria-valuenow={Math.round(loaded.value * 100)}
      >
        <i style={{ transform: `scaleX(${loaded.value})` }} />
      </div>
    )}
  </div>
);
