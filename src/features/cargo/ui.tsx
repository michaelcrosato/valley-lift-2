import { signal } from '@preact/signals';
import { createRef } from 'preact';
import { playerCraft } from '#features/flight/api.ts';
import type { MessageId } from '#text/messages.ts';
import { t } from '#text/text.ts';
import { defineUi } from '#ui/feature.ts';
import { above, Hold, leftIn, OPEN } from './api.ts';
import './ui.css';

/** The pot as one sees it from behind and a little above. Half of its width in the picture, and how far one looks down. */
const R = 40;
const DOWN = 0.36;
const SIN = Math.sin(DOWN);
const COS = Math.cos(DOWN);
/** The rim and the bottom of it. */
const RIM = -16;
const FLOOR = 28;
/** So close below the rim one ought to be careful, metres. */
const CLOSE = 0.011;

/** What is in an open pot aboard, how it lies, and how many spoons of it are left. */
export default defineUi({
  id: 'cargo',
  create() {
    const pot = createRef<HTMLDivElement>();
    const top = createRef<SVGEllipseElement>();
    const inside = createRef<SVGPathElement>();
    const drops = createRef<SVGGElement>();
    const left = signal(0);
    const of = signal<MessageId | undefined>(undefined);
    /** Of what one looks into from above. Without one it is soup. */
    const colour = signal<string | undefined>(undefined);
    let spills = 0;

    const Pot = () =>
      of.value ? (
        <div class="pot" ref={pot} style={colour.value ? { '--pour': colour.value } : {}} aria-hidden="true">
          <svg viewBox="-52 -48 104 92">
            <path
              class="body"
              d={`M${-R} ${RIM} L${-R + 4} ${FLOOR} A${R - 4} 12 0 0 0 ${R - 4} ${FLOOR} L${R} ${RIM}`}
            />
            <ellipse class="far" cy={RIM} rx={R} ry={R * SIN} />
            <path class="soup" ref={inside} />
            <ellipse class="top" ref={top} rx={R - 1} ry={R - 1} />
            <path class="near" d={`M${-R} ${RIM} A${R} ${R * SIN} 0 0 0 ${R} ${RIM}`} />
            <g class="drops" ref={drops}>
              <circle r="4" />
              <circle r="3" cx="7" cy="-5" />
              <circle r="2.4" cx="-5" cy="-7" />
            </g>
          </svg>
          <div>
            <b>{left}</b>
            <small>{t(of.value, { n: left.value })}</small>
          </div>
        </div>
      ) : null;

    return {
      slots: { aid: Pot },
      frame({ dt, world }) {
        const p = playerCraft(world);
        const kinds = world.content(OPEN);
        const c = p && world.get(p.entity, Hold)?.crates.find((q) => kinds.has(q.kind));
        const o = c && kinds.get(c.kind);
        of.value = o?.of as MessageId | undefined;
        colour.value = o?.bare?.colour;
        if (!c || !o || !pot.current) return;
        left.value = leftIn(world, c);
        const { x, z } = c.wave ?? { x: 0, z: 0 };
        // How far below the rim it is in the picture when it lies still.
        const still = RIM + ((o.rim + (1 - c.condition) * o.deep) / o.half) * R * COS;
        top.current?.setAttribute(
          'transform',
          `matrix(1 ${(-x * COS).toFixed(3)} 0 ${(SIN - z * COS).toFixed(3)} 0 ${still.toFixed(1)})`,
        );
        const side = x * R * COS;
        inside.current?.setAttribute(
          'd',
          `M${-R + 1} ${(still + side).toFixed(1)} L${-R + 5} ${FLOOR} A${R - 5} 11 0 0 0 ${R - 5} ${FLOOR} L${R - 1} ${(still - side).toFixed(1)} Z`,
        );
        const gap = -above(o, { x, z, vx: 0, vz: 0 }, c.condition);
        spills = Math.max(0, spills - dt);
        const over = gap < 0 || spills > 0;
        pot.current.classList.toggle('over', over);
        pot.current.classList.toggle('close', !over && gap < CLOSE);
        if (gap >= 0) return;
        spills = 0.35;
        // Over the rim where it stands highest.
        const n = Math.hypot(x, z) || 1;
        drops.current?.setAttribute(
          'transform',
          `translate(${((x / n) * R).toFixed(1)} ${(RIM + (z / n) * R * SIN - 5).toFixed(1)})`,
        );
      },
      reset() {
        of.value = undefined;
        spills = 0;
      },
    };
  },
});
