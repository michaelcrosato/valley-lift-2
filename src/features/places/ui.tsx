import { signal } from '@preact/signals';
import { createRef } from 'preact';
import { clamp, damp, lerp, type World } from '#kernel/index.ts';
import { fromSite, toSite } from '#world/site.ts';
import { AIRFRAMES, Hanging, playerCraft, washReaches } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { defineUi } from '#ui/feature.ts';
import {
  closest,
  landingAt,
  LANDINGS,
  overhead,
  PLACES,
  type Goal,
  type Landing,
  type Strung,
} from './api.ts';
import './ui.css';

/** Shown below this height, this near a pad, and this slow. */
const LOW = 45;
const NEAR = 75;
const SLOW = 22;
/** Away from the pad this fast it is leaving, m/s. Any faster, and the aid would show red first. */
const AWAY = 2.4;
/** With something on a line it is that which has to come down softly. Then this is shown anywhere, from this height on. */
const LOADED = 14;
/** Metres from the middle of the picture to its edge, far out and close in. Where the wind does harm one sees it all. */
const REACH = [46, 15] as const;
const REACH_WIND = [46, 31] as const;
/** Onto a wall it goes by the width of a hand. */
const REACH_WALL = [46, 5.5] as const;
/** Somebody waits for you at a landing without a pad, so it goes before a pad that is so many metres closer. */
const WANTED = 12;
/** Under a helicopter that is to stay in the air they have their arms up already, whatever pad is right below. */
const RAISED = 40;
/** The bar for the height is so many metres long then, and otherwise, and with something on a line. */
const TALL = { hover: 7, perch: 7, land: 30 } as const;
/** From the skids up to the middle of the body, metres, and how far to each side they are, and how long. */
const SKIDS = 1.75;
const SKID = { out: 1.15, wide: 0.24, long: 3.6 } as const;
/**
 * Wires so close by are drawn, and so many of them at most. Where there is no pad this is shown because of them too: to a
 * pilot this close to one, this low, and this slow.
 */
const WIRES = { all: 6, near: 48, close: 24, low: 18, slow: 12 } as const;
/** Between the tips of the blades and a wire, metres: from here on it is drawn as what it is. */
const SPARE = 3;
/** Metres. A haycock drawn as large as it is would be a dot nobody sees. */
const DOT = 1.7;
/** And a load is drawn so wide. */
const LOAD = 2.2;

/** Looking down past your own skids: where the pad is, which way you are sliding, and where that is what hangs below. */
export default defineUi({
  id: 'places',
  create() {
    const box = createRef<HTMLDivElement>();
    const pad = createRef<SVGGElement>();
    const field = createRef<SVGGElement>();
    const own = createRef<SVGPathElement>();
    const wind = createRef<SVGCircleElement>();
    const drift = createRef<SVGLineElement>();
    const line = createRef<SVGLineElement>();
    const load = createRef<SVGRectElement>();
    const edge = createRef<SVGRectElement>();
    const bar = createRef<HTMLElement>();
    const band = createRef<HTMLElement>();
    const wires = createRef<SVGGElement>();
    const blades = createRef<SVGCircleElement>();
    const light = createRef<SVGGElement>();
    /** The landing without a pad that is shown, and what to keep the wind off there, in its own axes. */
    const landing = signal<Landing | undefined>(undefined);
    const spared = signal<readonly { x: number; z: number }[]>([]);
    let reach: number = REACH[0];
    let strung: readonly Strung[] = [];
    let look = 0;
    let begun = false;
    let leaves = false;
    let vx = 0;
    let vz = 0;

    const Field = () => {
      const l = landing.value;
      if (!l) return null;
      const { wide = 0, long = 0 } = l.mark ?? {};
      return (
        <>
          {l.ring && <circle class="reach" r={l.ring === true ? l.radius : l.ring} />}
          {spared.value.map(({ x, z }) => (
            <circle key={`${x} ${z}`} class="spare" cx={x} cy={z} r={DOT} />
          ))}
          <rect class="mark" x={-wide / 2} y={-long / 2} width={wide} height={long} />
          {l.perch && (
            <rect
              class="rest"
              x={l.perch * SKID.out - SKID.wide / 2}
              y={-SKID.long / 2 - 0.1}
              width={SKID.wide}
              height={SKID.long}
            />
          )}
        </>
      );
    };

    const Aid = () => (
      <div class="pad-aid" ref={box} aria-hidden="true">
        <svg viewBox="-100 -100 200 200">
          <rect
            ref={edge}
            class="edge"
            x="-.5"
            y="-.5"
            width="1"
            height="1"
            vector-effect="non-scaling-stroke"
          />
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
          <circle ref={blades} class="blades" r="0" />
          <g ref={wires}>
            {Array.from({ length: WIRES.all }, (_, i) => (
              <line key={i} class="wire" x1="0" y1="0" x2="0" y2="0" />
            ))}
          </g>
          <g ref={light} class="light">
            <circle r="13" />
            <circle r="5" />
          </g>
          <path
            ref={own}
            class="own"
            d="M-1.15 -2.1 V1.9 M1.15 -2.1 V1.9 M0 -3.6 V6.8 M-.9 6.8 H.9"
            vector-effect="non-scaling-stroke"
          />
          <line ref={drift} class="drift" x1="0" y1="0" x2="0" y2="0" />
          <line ref={line} class="line" x1="0" y1="0" x2="0" y2="0" />
          <rect ref={load} class="load" x={-LOAD / 2} y={-LOAD / 2} width={LOAD} height={LOAD} />
        </svg>
        <div class="down">
          <i ref={bar} />
          <b ref={band} />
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
        let least = NEAR;
        const hangs = world.get(p.entity, Hanging);
        /** What has to come down in the right spot. */
        const down = { x: b.p.x + (hangs?.off.x ?? 0), z: b.p.z + (hangs?.off.z ?? 0) };
        const nearer = (q: Goal, l?: Landing): void => {
          const d = Math.hypot(q.x - down.x, q.z - down.z);
          const cost = d - (l?.hover ? RAISED : l ? WANTED : 0);
          if (d < NEAR && cost < least && b.p.y > (q.y ?? -Infinity))
            [best, open, far, least] = [q, l, d, cost];
        };
        for (const [, q] of world.content(PLACES)) nearer(q);
        for (const [, l] of world.content(LANDINGS))
          if (l.when(world) && (l.load === true) === (hangs !== undefined)) nearer(landingAt(world, l), l);
        // What is under its middle does not matter when only one skid is to come down.
        const rests = open?.perch && best?.y !== undefined ? { ...best, y: best.y } : undefined;
        const height = hangs?.low ?? (rests ? Math.max(0, b.p.y - SKIDS - rests.y) : read.height);
        // Up on a bridge it matters most where that ends.
        const ground = world.use(Ground);
        const wall = rests && fromSite(rests, (open?.perch ?? 0) * SKID.out, 0);
        const floor =
          (wall && ground.floor(wall.x, wall.z, b.p.y)) ??
          ground.floor(b.p.x, b.p.z, b.p.y) ??
          (best && ground.floor(best.x, best.z, best.y ?? -Infinity));
        // There are hundreds of wires, so they are not looked for in every picture.
        if ((look -= dt) < 0) {
          look = 0.2;
          strung = read.speed < SLOW ? overhead(world, b.p.x, b.p.z, WIRES.near).slice(0, WIRES.all) : [];
        }
        const near = strung.map((s) => closest(s, b.p.x, b.p.z));
        const wire = near.reduce((n, w) => Math.min(n, w.y + SPARE > b.p.y - SKIDS ? w.away : n), Infinity);
        const wired = wire < WIRES.close && read.height < WIRES.low && read.speed < WIRES.slow;
        // Whoever has taken off here and flies away is not shown how to land.
        begun = read.landed || (begun && best !== undefined);
        const away = best && far > 3 ? ((down.x - best.x) * b.v.x + (down.z - best.z) * b.v.z) / far : 0;
        leaves = begun && away > (leaves ? 1 : AWAY);
        const on =
          !wrecked &&
          !read.landed &&
          read.speed < SLOW &&
          (wired ||
            ((floor !== undefined || (best !== undefined && !leaves)) && height < LOW) ||
            (hangs !== undefined && height < LOADED));
        box.current.classList.toggle('on', on);
        if (!on) return;
        // The nose is up. Everything else turns round it.
        const c = Math.cos(read.heading);
        const s = Math.sin(read.heading);
        const local = (x: number, z: number): [number, number] => [x * c + z * s, -x * s + z * c];
        /** Something on the ground, so many times as large. */
        const laid = (q: Pick<Goal, 'x' | 'z' | 'heading'>, k: number, wide: number, long = wide): string => {
          const [x, z] = local(q.x - b.p.x, q.z - b.p.z);
          const turn = ((q.heading - read.heading) * 180) / Math.PI;
          return `translate(${(x * k).toFixed(2)} ${(z * k).toFixed(2)}) rotate(${turn.toFixed(2)}) scale(${(wide * k).toFixed(3)} ${(long * k).toFixed(3)})`;
        };
        const [out, in_] = open?.spares ? REACH_WIND : open?.perch ? REACH_WALL : REACH;
        const wide = lerp(in_, out, best ? clamp((far - 6) / 40, 0, 1) : 0);
        reach = damp(reach, Math.max(wide, wire < WIRES.close + 6 ? wire + 5 : 0), 2, dt);
        const k = 92 / reach;
        edge.current?.setAttribute('transform', floor ? laid(floor, k, floor.wide, floor.long) : 'scale(0)');
        if (best) {
          const { radius } = best;
          pad.current.setAttribute('transform', laid(best, k, open ? 0 : radius));
          pad.current.classList.toggle('in', far < radius * 0.55);
          field.current.setAttribute('transform', laid(best, k, open ? 1 : 0));
          field.current.classList.toggle('in', far < (typeof open?.ring === 'number' ? open.ring : radius));
          blown(world, open?.spares, best, b.p, k);
        } else {
          pad.current.setAttribute('transform', 'scale(0)');
          field.current.setAttribute('transform', 'scale(0)');
          wind.current?.setAttribute('r', '0');
        }
        landing.value = open;
        const { rotor } = world.define(AIRFRAMES, p.craft.airframe);
        const touches = wire < rotor.radius + SPARE;
        for (const [i, el] of [...(wires.current?.children ?? [])].entries()) {
          const s = strung[i];
          const [x1, z1] = s ? local(s.from.x - b.p.x, s.from.z - b.p.z) : [0, 0];
          const [x2, z2] = s ? local(s.to.x - b.p.x, s.to.z - b.p.z) : [0, 0];
          for (const [name, metres] of [
            ['x1', x1],
            ['y1', z1],
            ['x2', x2],
            ['y2', z2],
          ] as const)
            el.setAttribute(name, (metres * k).toFixed(1));
          const at = near[i];
          const below = at !== undefined && at.y + SPARE < b.p.y - SKIDS;
          el.classList.toggle('below', below);
          el.classList.toggle('hit', at !== undefined && !below && at.away < rotor.radius + SPARE);
        }
        blades.current?.setAttribute('r', wire < WIRES.near ? (rotor.radius * k).toFixed(1) : '0');
        blades.current?.classList.toggle('hit', touches);
        const lit = open?.light?.(world);
        const [tx, tz] = lit ? local(lit.x - b.p.x, lit.z - b.p.z) : [0, 0];
        light.current?.setAttribute(
          'transform',
          `translate(${(tx * k).toFixed(1)} ${(tz * k).toFixed(1)}) scale(${lit ? 1 : 0})`,
        );
        const [lx, lz] = hangs ? local(hangs.off.x, hangs.off.z) : [0, 0];
        line.current?.setAttribute('x2', (lx * k).toFixed(1));
        line.current?.setAttribute('y2', (lz * k).toFixed(1));
        load.current?.setAttribute(
          'transform',
          `translate(${(lx * k).toFixed(1)} ${(lz * k).toFixed(1)}) scale(${hangs ? k : 0})`,
        );
        box.current.classList.toggle('laden', hangs !== undefined);
        own.current?.setAttribute('transform', `scale(${k})`);
        const [wx, wz] = local(b.v.x, b.v.z);
        vx = damp(vx, wx, 7, dt);
        vz = damp(vz, wz, 7, dt);
        // Two seconds of sliding, so the tip is where you will be if you do nothing.
        drift.current?.setAttribute('x2', (vx * 2 * k).toFixed(1));
        drift.current?.setAttribute('y2', (vz * 2 * k).toFixed(1));
        const holds = open?.hover;
        const quick = height < 12 && (read.climb < (hangs ? -1.6 : -1.9) || Math.hypot(vx, vz) > 2.6);
        box.current.classList.toggle('quick', quick);
        const tall = hangs ? LOADED : holds ? TALL.hover : rests ? TALL.perch : TALL.land;
        if (bar.current) bar.current.style.transform = `scaleY(${clamp(height / tall, 0, 1)})`;
        // Between two marks they can reach the hook.
        const fits = holds !== undefined && height > holds[0] && height < holds[1];
        box.current.classList.toggle('holds', holds !== undefined);
        box.current.classList.toggle('fits', fits);
        if (band.current && holds) {
          band.current.style.bottom = `${(100 * holds[0]) / tall}%`;
          band.current.style.height = `${(100 * (holds[1] - holds[0])) / tall}%`;
        }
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
