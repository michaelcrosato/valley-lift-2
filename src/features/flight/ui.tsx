import { signal } from '@preact/signals';
import { createRef } from 'preact';
import { clamp, damp, DEG, wrapAngle } from '#kernel/index.ts';
import { t } from '#text/text.ts';
import type { MessageId } from '#text/messages.ts';
import { defineUi } from '#ui/feature.ts';
import { settings } from '#ui/settings.ts';
import { heightIn, speedIn } from '#ui/units.ts';
import { waypoint } from '#ui/waypoint.ts';
import { AIRFRAMES, playerCraft } from './api.ts';
import './ui.css';

/** Width of one degree on the compass tape. */
const REM = 0.34;
const HALF = 66;
const LETTERS: Record<number, MessageId> = {
  0: 'flight.north',
  90: 'flight.east',
  180: 'flight.south',
  270: 'flight.west',
};
/** The power gauge goes a little past the limit, so going over can be seen. */
const TOP = 1.25;

type Warning = 'flight.warn.sink' | 'flight.warn.rotor' | 'flight.warn.power' | 'flight.warn.fuel';
/** Seconds each has to last before it is shown, most urgent first. */
const PATIENCE: Readonly<Record<Warning, number>> = {
  'flight.warn.sink': 0.25,
  'flight.warn.rotor': 0.3,
  'flight.warn.power': 0.9,
  'flight.warn.fuel': 1,
};
const WARNINGS = Object.keys(PATIENCE) as Warning[];

export default defineUi({
  id: 'flight',
  create(ctx) {
    const speed = signal(0);
    const height = signal(0);
    const power = signal(0);
    const minutes = signal(0);
    const strain = signal('');
    const thirst = signal('');
    /** Per cent of the helicopter that is still in order. Shown once something is not. */
    const whole = signal(100);
    const hurt = signal('');
    const sinking = signal(false);
    /** On the ground with the engine off there is only the fuel to read. */
    const parked = signal(false);
    /** A wreck has nothing to say. */
    const gone = signal(false);
    const warning = signal<Warning | undefined>(undefined);
    const bars = {
      vsi: createRef<HTMLElement>(),
      power: createRef<HTMLElement>(),
      fuel: createRef<HTMLElement>(),
      whole: createRef<HTMLElement>(),
    };
    const tape = createRef<HTMLDivElement>();
    const mark = createRef<HTMLDivElement>();
    let climb = 0;
    let torque = 0;
    let condition = 1;
    let warned = 0;
    const lasting = Object.fromEntries(WARNINGS.map((w) => [w, 0])) as Record<Warning, number>;

    const Dials = () => (
      <div class={gone.value ? 'dials gone' : parked.value ? 'dials parked' : 'dials'}>
        <div class="dial">
          <span>{t('flight.speed')}</span>
          <div>
            <b>{speed}</b>
            <small>{t(settings.units.value === 'metric' ? 'flight.kmh' : 'flight.kt')}</small>
          </div>
        </div>
        <div class="dial height">
          <span>{t('flight.height')}</span>
          <div>
            <b>{height}</b>
            <small>{t(settings.units.value === 'metric' ? 'flight.m' : 'flight.ft')}</small>
            <div class={sinking.value ? 'vsi fast' : 'vsi'}>
              <i ref={bars.vsi} />
            </div>
          </div>
        </div>
        <div class="gauges">
          <span>{t('flight.power')}</span>
          <div class={`gauge ${strain.value}`} style={{ '--limit': `${100 / TOP}%` }}>
            <i ref={bars.power} />
          </div>
          <em>
            {power}
            {t('flight.percent')}
          </em>
          <span>{t('flight.fuel')}</span>
          <div class={`gauge ${thirst.value}`} style={{ '--limit': '15%' }}>
            <i ref={bars.fuel} />
          </div>
          <em>{t('flight.minutes', { minutes: minutes.value })}</em>
          {whole.value < 99 && (
            <>
              <span>{t('flight.condition')}</span>
              <div class={`gauge ${hurt.value}`} style={{ '--limit': '25%' }}>
                <i ref={bars.whole} />
              </div>
              <em>
                {whole}
                {t('flight.percent')}
              </em>
            </>
          )}
        </div>
      </div>
    );

    const marks = Array.from({ length: 73 }, (_, i) => -180 + i * 10);
    const Compass = () => (
      <>
        <div class={gone.value ? 'compass gone' : 'compass'}>
          <div class="strip">
            <div ref={tape}>
              {marks.map((d) => {
                const letter = LETTERS[(d + 360) % 360];
                return letter ? (
                  <b key={d} style={{ left: `${d * REM}rem` }}>
                    {t(letter)}
                  </b>
                ) : (
                  <i key={d} style={{ left: `${d * REM}rem`, height: d % 30 === 0 ? '1.4rem' : undefined }} />
                );
              })}
            </div>
          </div>
          <div class="lubber" />
          <div class="mark" ref={mark}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2 21 13 12 9.5 3 13 Z" />
            </svg>
          </div>
        </div>
        {warning.value && (
          <div class="warning" role="alert">
            {t(warning.value)}
          </div>
        )}
      </>
    );

    return {
      slots: { instruments: Dials, top: Compass },
      reset() {
        warning.value = undefined;
      },
      frame({ dt, world }) {
        const p = playerCraft(world);
        if (!p) return;
        const { read, fuel, airframe, engine } = p.craft;
        const a = world.define(AIRFRAMES, airframe);
        parked.value = engine === 'off' && read.landed;
        gone.value = p.craft.wrecked;
        speed.value = speedIn(read.speed);
        height.value = heightIn(read.landed ? 0 : read.height);
        torque = damp(torque, engine === 'off' ? 0 : read.torque, 9, dt);
        power.value = Math.round(torque * 100);
        climb = damp(climb, read.landed ? 0 : read.climb, 8, dt);
        const cruise = a.engine.idleBurn + a.engine.burn * a.engine.power * 0.62;
        minutes.value = Math.round(fuel / cruise / 60);
        strain.value = torque > 1.005 ? 'bad' : torque > 0.92 ? 'warm' : '';
        thirst.value = fuel < a.fuelMax * 0.16 ? 'bad' : '';
        condition = damp(condition, p.craft.condition, 7, dt);
        whole.value = Math.round(condition * 100);
        hurt.value = condition < 0.27 ? 'bad' : condition < 0.6 ? 'warm' : '';
        if (bars.whole.current) bars.whole.current.style.transform = `scaleX(${condition})`;
        // Too fast to land on, and close enough to matter.
        sinking.value = read.climb < -2.4 && read.height < 25;
        if (bars.vsi.current) bars.vsi.current.style.transform = `scaleY(${clamp(-climb / 8, -1, 1)})`;
        if (bars.power.current) bars.power.current.style.transform = `scaleX(${clamp(torque / TOP, 0, 1)})`;
        if (bars.fuel.current) bars.fuel.current.style.transform = `scaleX(${fuel / a.fuelMax})`;

        const { x, z } = ctx.stage.focus;
        if (tape.current)
          tape.current.style.transform = `translateX(${(-(((read.heading / DEG) % 360) + 360) % 360) * REM}rem)`;
        const goal = waypoint.value;
        // Somewhere around here is no direction.
        const to = goal && Math.hypot(goal.x - x, goal.z - z) > (goal.about ?? 0) ? goal : undefined;
        if (mark.current) {
          mark.current.style.display = to ? '' : 'none';
          if (to) {
            const off = wrapAngle(Math.atan2(to.x - x, -(to.z - z)) - read.heading) / DEG;
            mark.current.style.transform = `translateX(${clamp(off, -HALF, HALF) * REM}rem)`;
          }
        }

        // One at a time, the most urgent first. A short twitch of the needle is not worth shouting about.
        const air = !read.landed && !p.craft.wrecked;
        const trouble: Readonly<Record<Warning, boolean>> = {
          'flight.warn.sink': air && read.vortex > 0.45,
          'flight.warn.rotor': air && engine === 'running' && read.rotor < 0.9,
          'flight.warn.power': air && read.torque > 1.06,
          'flight.warn.fuel': air && fuel < a.fuelMax * 0.1,
        };
        let now: Warning | undefined;
        for (const w of WARNINGS) {
          lasting[w] = trouble[w] ? lasting[w] + dt : 0;
          if (lasting[w] > PATIENCE[w]) now ??= w;
        }
        warned -= dt;
        if (now) {
          warning.value = now;
          warned = 1.4;
        } else if (warned <= 0) warning.value = undefined;
      },
    };
  },
});
