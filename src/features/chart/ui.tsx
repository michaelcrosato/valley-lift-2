import { signal } from '@preact/signals';
import { createRef, Fragment, type JSX } from 'preact';
import { TAU, wrapAngle, type World } from '#kernel/index.ts';
import { HOME } from '#features/outfit/api.ts';
import { LANDMARKS } from '#features/landmarks/api.ts';
import { PLACES, playerAt } from '#features/places/api.ts';
import { pieces, say, t } from '#text/text.ts';
import { aside, besides, closeUp, inHand, talking } from '#ui/aside.ts';
import { defineUi } from '#ui/feature.ts';
import { Glyph } from '#ui/glyph.tsx';
import { room } from '#ui/room.ts';
import { Round } from '#ui/touch.tsx';
import { distance, timeOfDay } from '#ui/units.ts';
import { waypoint } from '#ui/waypoint.ts';
import { WORLD_SIZE } from '#world/layout.ts';
import { Chart, shareOf, type Spot } from './api.ts';
import { drawMap, MEASURE, type Label } from './ui/marks.ts';
import { Sheet } from './ui/sheet.ts';
import './ui.css';

/** Metres from one side of the paper to the other while you fly. On the ground you spread out all of it. */
const AROUND = 3400;
/** Seconds on the ground before you do, and seconds between two pictures of the map. */
const SETTLED = 1.2;
const EVERY = 0.1;
/** Milliseconds a picture of the game can spare for drawing. */
const SPARE = 3;
/** Seconds the hint stays, and how long nobody must have talked before it. */
const STAYS = 9;
const PAUSE = 1.5;
/** Closer to the camp than this, one is there. */
const THERE = 220;
const WAYS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;

/** What is written on it: everything you know the name of. */
const namesOf = (world: World): Label[] => {
  const places = [...world.content(PLACES).values()].filter((p) => p.known?.(world) !== false);
  const all = [...places, ...world.content(LANDMARKS).values()];
  const names = new Map<string, Label>();
  for (const { name, x, z } of all)
    if (name !== undefined && !names.has(name)) names.set(name, { x, z, text: say(name) });
  return [...names.values()];
};

/** The map in the pilot's hand. It shows where you are for as long as you can see that for yourself. */
export default defineUi({
  id: 'chart',
  order: 40,
  create(ctx) {
    const whole = signal(false);
    const open = signal(false);
    const words = signal('');
    const share = signal('');
    const hint = signal(false);
    const flies = signal(false);
    const box = createRef<HTMLElement>();
    const paper = createRef<HTMLCanvasElement>();
    let sheet: Sheet | undefined;
    let still = 0;
    let since = 0;
    let quiet = 0;
    /** Seconds the hint has been up. Below 0 there is none. */
    let told = -1;

    /** How far off the camp is and which way you are from it, as well as anybody can tell. */
    const caption = (world: World, at: Spot, certain: boolean): string => {
      const home = world.define(PLACES, HOME);
      const [dx, dz] = [at.x - home.x, at.z - home.z];
      const far = Math.hypot(dx, dz);
      const params = {
        far: distance(far),
        way: WAYS[Math.round((wrapAngle(Math.atan2(dx, -dz)) / TAU) * 8 + 8) % 8]!,
        camp: say(home.name),
      };
      if (!certain) return t('chart.astray', params);
      return far < THERE ? t('chart.home', params) : t('chart.where', params);
    };

    const paint = (world: World): void => {
      const c = paper.current;
      const you = playerAt(world);
      const g = c?.getContext('2d');
      if (!c || !g || !you || !sheet) return;
      const chart = world.state(Chart);
      const fine = Math.min(2, window.devicePixelRatio || 1);
      const size = Math.round(c.clientWidth * fine);
      if (size === 0) return;
      if (c.width !== size) c.width = c.height = size;
      const { sure, reckoned } = chart;
      const middle = reckoned ?? you;
      const known = reckoned === null;
      drawMap(
        g,
        size,
        room.rem * fine,
        sheet.picture,
        whole.value ? { x: 0, z: 0, across: WORLD_SIZE } : { ...middle, across: AROUND },
        {
          chart,
          you: known ? { x: you.x, z: you.z, heading: you.craft.read.heading } : undefined,
          goal: waypoint.value,
          names: namesOf(world),
          river: t('chart.river'),
          sureAt: sure ? timeOfDay(sure.at % 24) : '',
          said: (n) => t(`chart.note.${n.what}`, { day: n.day }),
          measure: distance(MEASURE),
        },
      );
      words.value = caption(world, middle, known);
      share.value = t('chart.share', { percent: Math.floor(shareOf(chart) * 100) });
    };

    const Paper = (): JSX.Element | null =>
      open.value ? (
        <section class={whole.value ? 'chart whole' : 'chart'} aria-label={t('chart.name')} ref={box}>
          <canvas ref={paper} aria-hidden="true" />
          <p>
            <span>{words}</span>
            {whole.value && <small>{share}</small>}
          </p>
        </section>
      ) : null;

    const Hint = (): JSX.Element | null =>
      hint.value ? (
        <div class="hint" role="status">
          {pieces('chart.hint', { map: <Glyph name="map" /> }).map((p, i) => (
            <Fragment key={i}>{p}</Fragment>
          ))}
        </div>
      ) : null;

    const fold = (): void => {
      if (inHand.peek() === 'map') inHand.value = undefined;
    };

    return {
      slots: {
        side: Paper,
        hints: Hint,
        buttons: () => (flies.value ? <Round action="map" input={ctx.input} /> : null),
      },
      reset() {
        fold();
        sheet?.clear();
        told = -1;
        hint.value = false;
        still = SETTLED;
      },
      event(e) {
        // Nobody holds on to a map while they fall.
        if (e.type === 'flight:crash') fold();
        else if (e.type === 'chart:grown' && !ctx.sim.world.state(Chart).looked && told < 0) told = 0;
        else if (e.type === 'chart:looked') told = -1;
      },
      frame({ dt, world }) {
        const you = playerAt(world);
        flies.value = you?.craft.wrecked === false;
        quiet = talking.value ? 0 : quiet + dt;
        if (told >= 0 && (told > 0 || quiet > PAUSE)) told += dt;
        if (told > STAYS) told = -1;
        hint.value = told > 0;

        const up = inHand.value === 'map' && !closeUp.value;
        if (open.value && !up) aside.value = 0;
        open.value = up;
        if (!up || !you) return;
        still = you.craft.read.landed ? still + dt : 0;
        whole.value = still >= SETTLED;
        since += dt;
        sheet ??= new Sheet();
        const chart = world.state(Chart);
        sheet.take(chart.seen);
        const at = whole.value ? you : (chart.reckoned ?? you);
        const more = sheet.work(world, SPARE, at.x, at.z);
        if (since < EVERY && !more) return;
        since = 0;
        paint(world);
        if (box.current) aside.value = whole.value ? besides(box.current) : 0;
      },
    };
  },
});
