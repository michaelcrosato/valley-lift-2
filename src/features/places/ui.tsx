import { createRef } from 'preact';
import { clamp, damp, lerp } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';
import { defineUi } from '#ui/feature.ts';
import { PLACES, type Place } from './api.ts';
import './ui.css';

/** Shown below this height, this near a pad, and this slow. */
const LOW = 45;
const NEAR = 75;
const SLOW = 22;
/** Metres from the middle of the picture to its edge, far out and close in. */
const REACH = [46, 15] as const;

/** Looking down past your own skids: where the pad is, and which way you are sliding. */
export default defineUi({
  id: 'places',
  create() {
    const box = createRef<HTMLDivElement>();
    const pad = createRef<SVGGElement>();
    const own = createRef<SVGPathElement>();
    const drift = createRef<SVGLineElement>();
    const bar = createRef<HTMLElement>();
    let reach: number = REACH[0];
    let vx = 0;
    let vz = 0;

    const Aid = () => (
      <div class="pad-aid" ref={box} aria-hidden="true">
        <svg viewBox="-100 -100 200 200">
          <g ref={pad}>
            <circle class="pad" r="1" vector-effect="non-scaling-stroke" />
            <path
              class="pad-h"
              d="M-.3 -.42 V.42 M.3 -.42 V.42 M-.3 0 H.3"
              vector-effect="non-scaling-stroke"
            />
          </g>
          <path
            ref={own}
            class="own"
            d="M-1.15 -2.1 V1.9 M1.15 -2.1 V1.9 M0 -3.6 V6.8 M-.9 6.8 H.9"
            vector-effect="non-scaling-stroke"
          />
          <line ref={drift} class="drift" x1="0" y1="0" x2="0" y2="0" />
        </svg>
        <div class="down">
          <i ref={bar} />
        </div>
      </div>
    );

    return {
      slots: { aid: Aid },
      frame({ dt, world }) {
        const p = playerCraft(world);
        if (!p || !box.current || !pad.current) return;
        const b = world.need(p.entity, Body);
        const { read, wrecked } = p.craft;
        let best: Place | undefined;
        let far = NEAR;
        for (const [, q] of world.content(PLACES)) {
          const d = Math.hypot(q.x - b.p.x, q.z - b.p.z);
          if (d < far) [best, far] = [q, d];
        }
        const on = best !== undefined && !wrecked && !read.landed && read.height < LOW && read.speed < SLOW;
        box.current.classList.toggle('on', on);
        if (!best || !on) return;
        // The nose is up. Everything else turns round it.
        const c = Math.cos(read.heading);
        const s = Math.sin(read.heading);
        const local = (x: number, z: number): [number, number] => [x * c + z * s, -x * s + z * c];
        const [px, pz] = local(best.x - b.p.x, best.z - b.p.z);
        reach = damp(reach, lerp(REACH[1], REACH[0], clamp((far - 6) / 40, 0, 1)), 2, dt);
        const k = 92 / reach;
        const inside = far < best.radius * 0.55;
        pad.current.setAttribute(
          'transform',
          `translate(${(px * k).toFixed(2)} ${(pz * k).toFixed(2)}) rotate(${((best.heading - read.heading) * 180) / Math.PI}) scale(${best.radius * k})`,
        );
        pad.current.classList.toggle('in', inside);
        own.current?.setAttribute('transform', `scale(${k})`);
        const [wx, wz] = local(b.v.x, b.v.z);
        vx = damp(vx, wx, 7, dt);
        vz = damp(vz, wz, 7, dt);
        // Two seconds of sliding, so the tip is where you will be if you do nothing.
        drift.current?.setAttribute('x2', (vx * 2 * k).toFixed(1));
        drift.current?.setAttribute('y2', (vz * 2 * k).toFixed(1));
        const quick = read.height < 12 && (read.climb < -1.9 || Math.hypot(vx, vz) > 2.6);
        box.current.classList.toggle('quick', quick);
        if (bar.current) bar.current.style.transform = `scaleY(${clamp(read.height / 30, 0, 1)})`;
      },
    };
  },
});
