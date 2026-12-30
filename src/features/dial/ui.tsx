import { signal } from '@preact/signals';
import { createRef, Fragment, type JSX } from 'preact';
import { HOUR } from '#features/clock/api.ts';
import type { MessageId } from '#text/messages.ts';
import { language, pieces, say, t } from '#text/text.ts';
import { busy, talking } from '#ui/aside.ts';
import { device } from '#ui/device.ts';
import { defineUi } from '#ui/feature.ts';
import { Glyph } from '#ui/glyph.tsx';
import { timeOfDay } from '#ui/units.ts';
import {
  Dial,
  FROM,
  goneOf,
  mayListen,
  nextOn,
  onAt,
  PROGRAMMES,
  STATIONS,
  TO,
  tuned,
  worthIt,
  type Sent,
} from './api.ts';
import { Copy, placeIn } from './ui/copy.ts';
import { offered, spoken } from './ui/shared.ts';
import './ui.css';

/** Seconds without a word on the radio before the offer comes up. */
const PAUSE = 0.8;
/** Below this one hears that somebody is there, and nothing more. */
const THERE = 0.12;
/** What is painted on the glass, and how far apart the small lines are. */
const NUMBERS = [600, 700, 800, 1000, 1200, 1400, 1600];
const LINES = Array.from({ length: Math.floor((TO - 540) / 20) + 1 }, (_, i) => 540 + i * 20);

const share = (kilohertz: number): number => (kilohertz - FROM) / (TO - FROM);
const left = (kilohertz: number): { left: string } => ({ left: `${(share(kilohertz) * 100).toFixed(2)}%` });

/** Dagny's second receiver: its glass, the needle, and what comes out of it. */
export default defineUi({
  id: 'dial',
  order: 60,
  create(ctx) {
    const { input } = ctx;
    const on = signal(false);
    /** The station that is coming in, and whether you know who it is. */
    const station = signal<string | undefined>(undefined);
    const known = signal(false);
    const kilohertz = signal(0);
    const words = signal('');
    /** What is on, or what comes next and when, for a station you know. */
    const now = signal<string | undefined>(undefined);
    const next = signal<string | undefined>(undefined);
    /** Pencil marks on the glass, and which of them have somebody at the microphone. */
    const marks = signal('');
    const needle = createRef<HTMLDivElement>();
    const eye = createRef<HTMLElement>();
    const glass = createRef<HTMLDivElement>();
    const copy = new Copy();
    let still = 0;
    let texts: { of: Sent; language: string; lines: readonly string[] } | undefined;
    let finger: number | undefined;

    const Offer = (): JSX.Element | null =>
      offered.value ? (
        <button type="button" class="hint tuner-offer" onClick={() => input.tap('tune', false)}>
          {pieces('dial.hint', { tune: <Glyph name="tune" /> }).map((p, i) => (
            <Fragment key={i}>{p}</Fragment>
          ))}
        </button>
      ) : null;

    const drag = (e: PointerEvent): void => {
      const box = glass.current?.getBoundingClientRect();
      if (!box || finger !== e.pointerId) return;
      ctx.sim.send('dial:tune', { to: FROM + ((e.clientX - box.left) / box.width) * (TO - FROM) });
    };
    const drop = (e: PointerEvent): void => {
      if (finger === e.pointerId) finger = undefined;
    };

    const Glass = (): JSX.Element => (
      <div
        class="glass"
        dir="ltr"
        aria-hidden="true"
        ref={glass}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          finger = e.pointerId;
          drag(e);
        }}
        onPointerMove={drag}
        onPointerUp={drop}
        onPointerCancel={drop}
      >
        {LINES.map((k) => (
          <i key={k} class={k % 100 === 0 ? 'long' : undefined} style={left(k)} />
        ))}
        {NUMBERS.map((k) => (
          <b key={k} style={left(k)}>
            {k}
          </b>
        ))}
        {marks.value
          .split(' ')
          .filter(Boolean)
          .map((m) => {
            const id = m.replace('!', '');
            return (
              <s
                key={id}
                class={m === id ? undefined : 'sends'}
                style={left(ctx.sim.world.define(STATIONS, id).kilohertz)}
              />
            );
          })}
        <div class="needle" style={left(kilohertz.peek())} ref={needle} />
      </div>
    );

    const Name = (): JSX.Element => (
      <b>
        {station.value === undefined
          ? t('dial.nobody')
          : known.value
            ? t(`dial.station.${station.value}` as MessageId)
            : t('dial.somebody')}
      </b>
    );

    const Receiver = (): JSX.Element | null =>
      on.value ? (
        <section class="tuner" aria-label={t('dial.name')}>
          <header>
            <Name />
            <span>{now.value ? t(`dial.on.${now.value}` as MessageId) : null}</span>
            <small>{t('dial.kilohertz', { at: kilohertz.value })}</small>
            <em ref={eye} aria-hidden="true" />
          </header>
          {next.value && !words.value ? (
            <p class="pencil">{next.value}</p>
          ) : (
            <p aria-live="off">{words.value}</p>
          )}
          <Glass />
          <footer>
            <span>
              {device.value === 'keys' ? (
                <>
                  <Glyph name="leanLeft" />
                  <Glyph name="leanRight" />
                </>
              ) : (
                <Glyph name="tilt" />
              )}
              {t('dial.turn')}
            </span>
            <button type="button" onClick={() => input.tap('tune', false)}>
              <Glyph name="tune" />
              {t('dial.off')}
            </button>
          </footer>
        </section>
      ) : null;

    const silence = (): void => {
      spoken.value = undefined;
      words.value = '';
      copy.clear();
    };

    return {
      slots: {
        hints: () => (
          <>
            <Offer />
            <Receiver />
          </>
        ),
      },
      reset() {
        offered.value = false;
        on.value = false;
        busy.value = false;
        texts = undefined;
        finger = undefined;
        still = 0;
        silence();
      },
      frame({ dt, world }) {
        const d = world.state(Dial);
        still = talking.value ? 0 : still + dt;
        offered.value = !d.on && still > PAUSE && mayListen(world) && worthIt(world);
        on.value = d.on;
        busy.value = d.on;
        if (!d.on) {
          silence();
          return;
        }

        const near = tuned(world);
        const clear = near?.clear ?? 0;
        const id = near && clear > THERE ? near.id : undefined;
        station.value = id;
        known.value = id !== undefined && d.found.includes(id);
        kilohertz.value = Math.round(d.at);
        marks.value = d.found.map((f) => (onAt(world, f) ? `${f}!` : f)).join(' ');
        if (needle.current) needle.current.style.left = `${(share(d.at) * 100).toFixed(3)}%`;
        // The dark part of the magic eye closes as a station comes in.
        eye.current?.style.setProperty('--dark', `${Math.round(150 - 138 * clear)}deg`);

        const sent = id !== undefined && id === d.station ? d.sent : null;
        now.value = known.value ? sent?.programme : undefined;
        if (!sent) {
          silence();
          if (!known.value || id === undefined) next.value = undefined;
          else {
            const then = nextOn(world, id);
            next.value =
              then &&
              t('dial.next', { what: t(`dial.on.${then.id}` as MessageId), time: timeOfDay(then.at) });
          }
          return;
        }
        next.value = undefined;
        if (texts?.of !== sent || texts.language !== language.value)
          texts = { of: sent, language: language.value, lines: sent.lines.map((l) => say(l.line, l.params)) };
        const { lines } = texts;
        const room = world.define(PROGRAMMES, sent.programme).lasts * HOUR;
        const place = placeIn(lines, room, goneOf(world, sent));
        const line = place && sent.lines[place.line];
        if (!line) {
          silence();
          return;
        }
        const key = `${sent.programme}.${String(sent.begun)}.${String(place.line)}`;
        const text = lines[place.line]!;
        words.value = copy.hear(key, text, place.into / place.seconds, clear);
        const { into: gone, seconds } = place;
        // Nobody goes on talking behind the menu. Afterwards the voice comes in where the words are.
        if (gone >= seconds || dt === 0) spoken.value = undefined;
        else if (spoken.value?.key !== key) spoken.value = { key, who: line.who, text, seconds, gone };
      },
    };
  },
});
