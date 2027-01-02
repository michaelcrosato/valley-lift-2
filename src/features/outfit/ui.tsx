import { signal } from '@preact/signals';
import { say, t } from '#text/text.ts';
import { defineUi } from '#ui/feature.ts';
import { Outfit } from './api.ts';
import './ui.css';

/** Seconds a change stays on the screen. */
const SHOW = 5;

export default defineUi({
  id: 'outfit',
  create() {
    const shown = signal<number | undefined>(undefined);
    const change = signal<{ amount: number; what: string } | undefined>(undefined);
    const fuelling = signal(false);
    let left = 0;

    const Money = () => (
      <>
        {shown.value !== undefined && (
          <div class="money">{t('outfit.money', { amount: Math.round(shown.value) })}</div>
        )}
        {change.value ? (
          <div
            class={change.value.amount < 0 ? 'money-change out' : 'money-change'}
            key={change.value.amount}
          >
            {change.value.amount > 0 ? '+' : '−'}
            {Math.abs(change.value.amount)} <span class="money-note">{say(change.value.what)}</span>
          </div>
        ) : fuelling.value ? (
          <div class="money-note">{t('outfit.fuelling')}</div>
        ) : null}
      </>
    );

    return {
      slots: { money: Money },
      about: (world) => ({ id: 'outfit.money', values: { amount: Math.round(world.state(Outfit).money) } }),
      reset() {
        shown.value = change.value = undefined;
      },
      event(e) {
        if (e.type !== 'outfit:money') return;
        const { amount, what } = e.data;
        change.value = { amount, what };
        left = SHOW;
      },
      frame({ dt, world }) {
        const { money, fuelling: kg } = world.state(Outfit);
        fuelling.value = kg > 0;
        // Counts up or down, so you see it happen.
        const from = shown.value ?? money;
        const step = Math.max(1, Math.abs(money - from) * Math.min(1, dt * 4));
        shown.value = Math.abs(money - from) <= step ? money : from + Math.sign(money - from) * step;
        left -= dt;
        if (left <= 0) change.value = undefined;
      },
    };
  },
});
