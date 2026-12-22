import { signal } from '@preact/signals';
import { Fragment, type JSX } from 'preact';
import type { World } from '#kernel/index.ts';
import { playerCraft, type CraftData } from '#features/flight/api.ts';
import { Jobs, objective } from '#features/jobs/api.ts';
import type { MessageId } from '#text/messages.ts';
import { pieces } from '#text/text.ts';
import { defineUi } from '#ui/feature.ts';
import { Glyph, type GlyphName } from '#ui/glyph.tsx';
import './ui.css';

interface Moment {
  readonly world: World;
  readonly craft: CraftData;
  /** Metres to where the job wants you, if it wants you somewhere. */
  readonly away: number;
}

/** A hint waits for its moment, stays until it is no longer needed, and does not come back. */
interface Hint {
  readonly id: MessageId;
  readonly when: (m: Moment) => boolean;
  readonly until: (m: Moment) => boolean;
  /** Longest it stays, seconds. */
  readonly most?: number;
}

const HINTS: readonly Hint[] = [
  {
    id: 'coach.engine',
    when: ({ craft, world }) =>
      craft.engine === 'off' && craft.read.landed && world.state(Jobs).active !== null,
    until: ({ craft }) => craft.engine !== 'off',
  },
  {
    id: 'coach.warm',
    when: ({ craft }) => craft.engine === 'starting',
    until: ({ craft }) => craft.engine !== 'starting',
  },
  {
    id: 'coach.lift',
    // While they are still carrying crates there is nothing to do but wait.
    when: ({ craft, world }) =>
      craft.engine === 'running' && craft.read.landed && world.state(Jobs).active?.stage === 'fly',
    until: ({ craft }) => !craft.read.landed && craft.read.height > 2.5,
  },
  {
    id: 'coach.hover',
    when: ({ craft }) => !craft.read.landed && craft.read.height > 2.5 && craft.read.speed < 6,
    until: ({ craft }) => craft.read.speed > 9,
    most: 4.5,
  },
  {
    id: 'coach.forward',
    when: ({ craft }) => !craft.read.landed && craft.read.height > 4,
    until: ({ craft }) => craft.read.speed > 14,
  },
  {
    id: 'coach.turn',
    when: ({ craft }) => !craft.read.landed && craft.read.speed > 12,
    until: ({ craft }) => Math.abs(craft.stick.yaw) > 0.4,
    most: 5,
  },
  {
    id: 'coach.look',
    when: ({ craft }) => !craft.read.landed && craft.read.speed > 25,
    until: () => false,
    most: 5,
  },
  {
    id: 'coach.slow',
    when: ({ craft, away }) => away < 620 && craft.read.speed > 18,
    until: ({ craft }) => craft.read.speed < 14,
    most: 14,
  },
  {
    id: 'coach.down',
    when: ({ craft, away }) => away < 16 && craft.read.speed < 5 && craft.read.height > 3,
    until: ({ craft }) => craft.read.landed || craft.read.height < 3,
    most: 14,
  },
];

const NAMES: readonly GlyphName[] = ['engine', 'tilt', 'climb', 'descend', 'yaw', 'look'];
const GLYPHS: Readonly<Record<string, JSX.Element>> = Object.fromEntries(
  NAMES.map((name) => [name, <Glyph key={name} name={name} />]),
);

/** Tells a new pilot which button does what, at the moment it is needed, until the first job is paid. */
export default defineUi({
  id: 'coach',
  create(ctx) {
    const now = signal<Hint | undefined>(undefined);
    const past = new Set<Hint>();
    let shown = 0;
    let gap = 0;

    const Line = () =>
      now.value ? (
        <div class="hint" key={now.value.id} role="status">
          {pieces(now.value.id, GLYPHS).map((p, i) => (
            <Fragment key={i}>{p}</Fragment>
          ))}
        </div>
      ) : null;

    return {
      slots: { hints: Line },
      reset() {
        now.value = undefined;
        past.clear();
      },
      frame({ dt, world }) {
        const craft = playerCraft(world)?.craft;
        if (!craft || craft.wrecked || world.state(Jobs).done.length > 0) {
          now.value = undefined;
          return;
        }
        const target = objective(world)?.target;
        const { x, z } = ctx.stage.focus;
        const m: Moment = {
          world,
          craft,
          away: target?.place ? Math.hypot(target.x - x, target.z - z) : Infinity,
        };
        const h = now.value;
        shown += dt;
        gap -= dt;
        if (h) {
          if ((h.until(m) && shown > 1.4) || shown > (h.most ?? Infinity)) {
            past.add(h);
            now.value = undefined;
            gap = 0.5;
          }
          return;
        }
        if (gap > 0) return;
        const next = HINTS.find((q) => !past.has(q) && q.when(m));
        if (next?.until(m)) past.add(next);
        else if (next) {
          now.value = next;
          shown = 0;
        }
      },
    };
  },
});
