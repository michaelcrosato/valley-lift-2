import { signal } from '@preact/signals';
import { createRef } from 'preact';
import { clamp, type World } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';
import type { MessageId } from '#text/messages.ts';
import { t } from '#text/text.ts';
import { BEARS, BRITTLE, broken, leftIn, trembles, type Crate } from '../api.ts';
import type { Gauge } from './gauge.ts';

/** One looks at the edges of the panes, as they stand in their crates. Between two of them, and between two crates. */
const STEP = 7.2;
const GAP = 6;
/** Where they stand, how tall they are, and what is left standing of a broken one. */
const FLOOR = 30;
const TALL = 52;
const STUMP = 17;
/** How far their upper ends knock to and fro at the worst, and how quickly, 1/s. */
const KNOCKS = 3.1;
const FAST = 47;
/** More than this breaks them soon. */
const MUCH = 0.75;
/** Seconds for which one sees that another one has gone. */
const SHOWN = 0.9;

/** What is brittle aboard: every piece of it, how it rattles, and how many are whole. */
export const panes = (): Gauge => {
  const box = createRef<HTMLDivElement>();
  const whole = createRef<SVGPathElement>();
  const stumps = createRef<SVGPathElement>();
  const left = signal(0);
  const all = signal(0);
  const of = signal<MessageId | undefined>(undefined);
  let much = 0;
  let time = 0;
  let gone = 0;

  return {
    View: () => {
      const wide = all.value * STEP + Math.ceil(all.value / 6) * GAP;
      return of.value ? (
        <div class="aboard panes" ref={box} aria-hidden="true">
          <svg viewBox={`${-4} -30 ${wide + 4} 68`}>
            <path class="stump" ref={stumps} />
            <path class="pane" ref={whole} />
            <path class="rack" d={`M0 ${FLOOR + 2} H${wide - 4} M0 ${FLOOR - 20} H${wide - 4}`} />
          </svg>
          <div>
            <b>{left}</b>
            <small>{t(of.value, { n: left.value })}</small>
          </div>
        </div>
      ) : null;
    },
    frame(dt: number, world: World, crates: readonly Crate[]) {
      const kinds = world.content(BRITTLE);
      const aboard = crates.filter((c) => kinds.has(c.kind)).sort((a, b) => a.id - b.id);
      const first = aboard[0] && kinds.get(aboard[0].kind);
      of.value = first?.of as MessageId | undefined;
      if (!first) return;
      const pieces = aboard.flatMap((c) => broken(c, kinds.get(c.kind)!.holds));
      const now = aboard.reduce((n, c) => n + leftIn(world, c), 0);
      if (all.value === pieces.length && now < left.value) gone = SHOWN;
      left.value = now;
      all.value = pieces.length;
      if (!box.current) return;
      const craft = playerCraft(world)?.craft;
      // Up at once, and slowly down again, so that one sees what has just happened.
      const shakes = craft ? trembles(craft.read) : 0;
      much = Math.max(shakes, much - dt * 1.6);
      time += dt;
      gone = Math.max(0, gone - dt);
      const swing = KNOCKS * clamp(much, 0, 1.2);
      let stand = '';
      let lie = '';
      pieces.forEach((gone_, n) => {
        const x = 2 + n * STEP + Math.floor(n / first.holds) * GAP;
        // None of them beats like its neighbour.
        const at = x + swing * Math.sin(time * (FAST + (n % 5) * 3.7) + n * 2.4);
        if (gone_) lie += `M${x} ${FLOOR} l1.5 ${-STUMP} l3 ${6 + (n % 3) * 3} `;
        else stand += `M${x} ${FLOOR} L${at.toFixed(1)} ${FLOOR - TALL} `;
      });
      whole.current?.setAttribute('d', stand);
      stumps.current?.setAttribute('d', lie);
      box.current.classList.toggle('over', much > MUCH || gone > 0);
      box.current.classList.toggle('close', much > BEARS + 0.1 && much <= MUCH && gone <= 0);
    },
    reset() {
      of.value = undefined;
      much = gone = 0;
    },
  };
};
