import { signal } from '@preact/signals';
import { createRef } from 'preact';
import { clamp, damp, lerp, type World } from '#kernel/index.ts';
import { toSite } from '#world/site.ts';
import { AIRFRAMES, playerCraft, washReaches } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';
import { defineUi } from '#ui/feature.ts';
import { landingAt, LANDINGS, PLACES, type Goal, type Landing } from './api.ts';
import './ui.css';

/** Shown below this height, this near a pad, and this slow. */
const LOW = 45;
const NEAR = 75;
const SLOW = 22;
/** Metres from the middle of the picture to its edge, far out and close in. Where the wind does harm one sees it all. */
const REACH = [46, 15] as const;
const REACH_WIND = [46, 31] as const;
/** From the skids up to the middle of the body, metres. */
const SKIDS = 1.75;
/** Metres. A haycock drawn as large as it is would be a dot nobody sees. */
const DOT = 1.7;

/** Looking down past your own skids: where the pad is, and which way you are sliding. */
export default defineUi({
  id: 'places',
  create() {
    const box = createRef<HTMLDivElement>();
    const pad = createRef<SVGGElement>();
    const field = createRef<SVGGElement>();
    const own = createRef<SVGPathElement>();
    const wind = createRef<SVGCircleElement>();
    const drift = createRef<SVGLineElement>();
    const bar = createRef<HTMLElement>();
    /** The landing without a pad that is shown, and what to keep the wind off there, in its own axes. */
    const landing = signal<Landing | undefined>(undefined);
    const spared = signal<readonly { x: number; z: number }[]>([]);
    let reach: number = REACH[0];
    let vx = 0;
    let vz = 0;

    const Field = () => {
      const l = landing.value;
      if (!l) return null;
      const { wide = 0, long = 0 } = l.mark ?? {};
      return (
        <>
          {spared.value.map(({ x, z }) => (
            <circle key={`${x} ${z}`} class="spare" cx={x} cy={z} r={DOT} />
          ))}
          <rect class="mark" x={-wide / 2} y={-long / 2} width={wide} height={long} />
        </>
      );
    };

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
          <circle ref={wind} class="wind" r="0" />
          <g ref={field}>
            <Field />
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
        if (!p || !box.current || !pad.current || !field.current) return;
        const b = world.need(p.entity, Body);
        const { read, wrecked } = p.craft;
        let best: Goal | undefined;
        let open: Landing | undefined;
        let far = NEAR;
        const nearer = (q: Goal, l?: Landing): void => {
          const d = Math.hypot(q.x - b.p.x, q.z - b.p.z);
          if (d < far) [best, open, far] = [q, l, d];
        };
        for (const [, q] of world.content(PLACES)) nearer(q);
        for (const [, l] of world.content(LANDINGS)) if (l.when(world)) nearer(landingAt(world, l), l);
        const on = best !== undefined && !wrecked && !read.landed && read.height < LOW && read.speed < SLOW;
        box.current.classList.toggle('on', on);
        if (!best || !on) return;
        // The nose is up. Everything else turns round it.
        const c = Math.cos(read.heading);
        const s = Math.sin(read.heading);
        const local = (x: number, z: number): [number, number] => [x * c + z * s, -x * s + z * c];
        const [px, pz] = local(best.x - b.p.x, best.z - b.p.z);
        const [out, in_] = open?.spares ? REACH_WIND : REACH;
        reach = damp(reach, lerp(in_, out, clamp((far - 6) / 40, 0, 1)), 2, dt);
        const k = 92 / reach;
        const inside = far < best.radius * 0.55;
        const turned = `translate(${(px * k).toFixed(2)} ${(pz * k).toFixed(2)}) rotate(${(((best.heading - read.heading) * 180) / Math.PI).toFixed(2)})`;
        pad.current.setAttribute('transform', `${turned} scale(${open ? 0 : best.radius * k})`);
        pad.current.classList.toggle('in', inside);
        field.current.setAttribute('transform', `${turned} scale(${open ? k : 0})`);
        landing.value = open;
        blown(world, open?.spares, best, b.p, k);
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

    /** How far your own wind does harm from this height, and what is inside of that. */
    function blown(
      world: World,
      spares: Landing['spares'],
      goal: Goal,
      at: Readonly<{ x: number; z: number }>,
      k: number,
    ): void {
      const p = playerCraft(world);
      const ring = wind.current;
      if (!ring || !p) return;
      if (!spares) {
        ring.setAttribute('r', '0');
        if (spared.value.length > 0) spared.value = [];
        return;
      }
      const list = spares.all(world).map((q) => toSite(goal, q.x, q.z));
      const same =
        list.length === spared.value.length &&
        list.every((q, i) => q.x === spared.value[i]!.x && q.z === spared.value[i]!.z);
      if (!same) spared.value = list;
      const { read, airframe } = p.craft;
      const hub = read.height + SKIDS + world.define(AIRFRAMES, airframe).rotor.hub.y;
      const wide = washReaches(read.blow, Math.max(0, hub - spares.tall), spares.stands);
      ring.setAttribute('r', (wide * k).toFixed(1));
      const here = toSite(goal, at.x, at.z);
      let harm = false;
      const dots = field.current?.querySelectorAll('.spare');
      for (const [i, q] of list.entries()) {
        const hit = Math.hypot(q.x - here.x, q.z - here.z) < wide;
        harm ||= hit;
        dots?.[i]?.classList.toggle('hit', hit);
      }
      ring.classList.toggle('hit', harm);
    }
  },
});
