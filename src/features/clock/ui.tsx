import { signal } from '@preact/signals';
import { defineUi } from '#ui/feature.ts';
import { timeOfDay } from '#ui/units.ts';
import { hourOf, rushing } from './api.ts';
import './ui.css';

/** Minutes between two times it shows. Anything finer would keep moving in the corner of the eye. */
const STEP = 5;

/** What time it is, in the corner under the money. */
export default defineUi({
  id: 'clock',
  order: 60,
  create() {
    const minutes = signal<number | undefined>(undefined);
    return {
      slots: {
        money: () =>
          minutes.value === undefined ? null : <div class="clock">{timeOfDay(minutes.value / 60)}</div>,
      },
      frame({ world }) {
        minutes.value = rushing(world) ? undefined : Math.floor((hourOf(world) * 60) / STEP) * STEP;
      },
    };
  },
});
