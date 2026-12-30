import { signal } from '@preact/signals';
import { createRef, Fragment, type JSX } from 'preact';
import { dayOf, hourOf } from '#features/clock/api.ts';
import type { MessageId } from '#text/messages.ts';
import { pieces, t } from '#text/text.ts';
import { busy, talking } from '#ui/aside.ts';
import { defineUi } from '#ui/feature.ts';
import { Glyph, type GlyphName } from '#ui/glyph.tsx';
import { timeOfDay } from '#ui/units.ts';
import { mayRest, nextRest, Rest, resting, shut } from './api.ts';
import { offered } from './ui/shared.ts';
import './ui.css';

/** Minutes between two times it shows while hours go by. Every single one would be a blur. */
const STEP = 5;
/** Seconds without a word on the radio before it comes up. */
const PAUSE = 0.8;

const Words = ({ id, name }: { id: MessageId; name: GlyphName }): JSX.Element => (
  <>
    {pieces(id, { [name]: <Glyph name={name} /> }).map((p, i) => (
      <Fragment key={i}>{p}</Fragment>
    ))}
  </>
);

/** The offer to lie down, and what is on the screen while the day goes by. */
export default defineUi({
  id: 'rest',
  order: 70,
  create({ input }) {
    /** Eyes that close or open, and hours that go by behind them. */
    const drowsy = signal(false);
    const watching = signal(false);
    const minutes = signal(0);
    const day = signal(1);
    const black = createRef<HTMLDivElement>();
    let still = 0;

    const Offer = (): JSX.Element | null =>
      offered.value ? (
        <button type="button" class="hint lie-down" onClick={() => input.tap('rest', false)}>
          <Words id={offered.value} name="rest" />
        </button>
      ) : null;

    const Hours = (): JSX.Element | null =>
      watching.value ? (
        <div class="hours" onPointerDown={() => input.tap('confirm', false)}>
          <p class="hours-time">
            <small>{t('rest.day', { day: day.value })}</small>
            {timeOfDay(minutes.value / 60)}
          </p>
          <p class="hours-stop">
            <Words id="rest.stop" name="confirm" />
          </p>
        </div>
      ) : null;

    return {
      slots: {
        hints: Offer,
        world: () => (
          <>
            <Hours />
            {drowsy.value && <div class="lids" ref={black} />}
          </>
        ),
      },
      reset() {
        offered.value = undefined;
        still = 0;
      },
      about: (world) => ({ id: 'rest.day', values: { day: dayOf(world) } }),
      frame({ dt, world }) {
        still = talking.value ? 0 : still + dt;
        offered.value =
          still > PAUSE && !busy.value && mayRest(world) ? (nextRest(world).hint as MessageId) : undefined;
        const { stage } = world.state(Rest);
        drowsy.value = resting(world);
        watching.value = stage === 'sleeps' || stage === 'stirs';
        minutes.value = Math.floor((hourOf(world) * 60) / STEP) * STEP;
        day.value = dayOf(world);
        if (black.current) black.current.style.opacity = shut(world).toFixed(3);
      },
    };
  },
});
