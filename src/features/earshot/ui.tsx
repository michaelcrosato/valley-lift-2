import { createRef, type JSX } from 'preact';
import { Vector3 } from 'three';
import { clamp01, lerp, vec3, type Vec3 } from '#kernel/index.ts';
import { PLACES } from '#features/places/api.ts';
import { defineUi } from '#ui/feature.ts';
import { heard, waypoint } from '#ui/waypoint.ts';
import { calledFrom } from './api.ts';
import './ui.css';

/** So many blows can be on the screen at once. */
const RINGS = 6;
/** Milliseconds a ring spreads. A bell takes its time, and wood has none. */
const SPREADS = { pan: 900, bell: 1700, knock: 800 } as const;
/** How big it gets: right in front of you, and from as far off as it matters. */
const [CLOSE, FAR] = [1.25, 0.6];

interface Ring {
  readonly el: { readonly current: HTMLDivElement | null };
  readonly from: Vec3;
  until: number;
}

/** Every blow is a ring where it sounds, for whoever plays without sound, or in a loud room. */
export default defineUi({
  id: 'earshot',
  create({ stage }) {
    const rings: Ring[] = Array.from({ length: RINGS }, () => ({
      el: createRef<HTMLDivElement>(),
      from: vec3(),
      until: 0,
    }));
    const p = new Vector3();
    let now = 0;
    let last = 0;

    const Rings = (): JSX.Element => (
      <>
        {rings.map(({ el }, i) => (
          <div key={i} class="heard" ref={el} aria-hidden="true">
            <i />
            <b />
          </div>
        ))}
      </>
    );

    /** Where on the screen that is. What is behind you or outside the picture sounds from its edge. */
    const place = (el: HTMLElement, at: Vec3): void => {
      const { camera } = stage;
      const away = p.set(at.x, at.y, at.z).applyMatrix4(camera.matrixWorldInverse).length();
      const behind = p.z > -0.5;
      let { x, y } = behind ? p : p.applyMatrix4(camera.projectionMatrix);
      const most = Math.max(Math.abs(x), Math.abs(y), 1e-3);
      if (behind || most > 1) [x, y] = [x / most, y / most];
      const size = lerp(CLOSE, FAR, clamp01(Math.log(away / 40) / Math.log(15)));
      const [left, top] = [(x * 0.5 + 0.5) * innerWidth, (0.5 - y * 0.5) * innerHeight];
      el.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) scale(${size.toFixed(2)})`;
    };

    return {
      slots: { world: Rings },
      reset() {
        heard.value = false;
        for (const r of rings) r.until = 0;
      },
      event(e) {
        if (e.type !== 'earshot:blow') return;
        const { x, y, z, strikes } = e.data;
        const ring = rings[(last = (last + 1) % RINGS)]!;
        Object.assign(ring.from, { x, y, z });
        ring.until = now + SPREADS[strikes] / 1000;
        const el = ring.el.current;
        if (!el) return;
        place(el, ring.from);
        const lasts = { duration: SPREADS[strikes], easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' };
        el.firstElementChild?.animate(
          [
            { transform: 'scale(0.12)', opacity: 0 },
            { transform: 'scale(0.25)', opacity: 1, offset: 0.08 },
            { transform: 'scale(0.75)', opacity: 0.85, offset: 0.6 },
            { transform: 'scale(1)', opacity: 0 },
          ],
          lasts,
        );
        el.lastElementChild?.animate([{ opacity: 1 }, { opacity: 0.8, offset: 0.5 }, { opacity: 0 }], lasts);
      },
      frame({ dt, world }) {
        now += dt;
        for (const r of rings) if (r.until > now && r.el.current) place(r.el.current, r.from);
        // Nobody can see that place, but one can hear it. Then the mark over it makes room for the rings.
        const to = waypoint.value;
        heard.value =
          to !== undefined &&
          [...world.content(PLACES)].some(
            ([id, q]) => Math.hypot(q.x - to.x, q.z - to.z) < 5 && calledFrom(world, id),
          );
      },
    };
  },
});
