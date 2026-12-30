import { clamp, damp, type Vec3 } from '#kernel/index.ts';

/** Radians higher with each try, and how high it goes at most: nearly above, and no further. */
const STEP = 0.13;
const STEEPEST = 1.32;
/** Metres to the left and the right of the middle that are asked about too. A pole hides one of them, a house all. */
const BESIDE = 1.3;
/** Metres of room behind the eye, so that it does not stand with its back in a wall. */
const ROOM = 0.7;
/** If it cannot see from anywhere, it comes in to before whatever is in the way, but no nearer than this share. */
const NEAREST = 0.42;

/** How far one sees from one spot towards another, as a share of the way: 1 is all of it. */
export type Sees = (from: Readonly<Vec3>, to: Readonly<Vec3>) => number;

/** How much of the way from an eye to a helicopter is free, for whoever wants to see more than a sliver of it. */
export const free = (sees: Sees, o: Readonly<Vec3>, eye: Readonly<Vec3>): number => {
  const dx = eye.x - o.x;
  const dy = eye.y - o.y;
  const dz = eye.z - o.z;
  const long = Math.hypot(dx, dy, dz);
  const flat = Math.hypot(dx, dz);
  if (long < 0.01) return 1;
  const more = (long + ROOM) / long;
  const to = { x: o.x + dx * more, y: o.y + dy * more, z: o.z + dz * more };
  const middle = sees(o, to);
  if (middle >= 1 || flat < 0.01) return 1;
  const sx = (-dz / flat) * BESIDE;
  const sz = (dx / flat) * BESIDE;
  const left = sees({ x: o.x + sx, y: o.y, z: o.z + sz }, to);
  const right = sees({ x: o.x - sx, y: o.y, z: o.z - sz }, to);
  // Two of three have to be in the way.
  return Math.max(Math.min(middle, left), Math.min(middle, right), Math.min(left, right));
};

/**
 * Trees give way to the eye, houses do not. When a wall or a roof stands between the eye and the helicopter, the eye
 * rises until it looks over it. It is up there quickly and comes down slowly, so that it does not nod its way along a
 * street.
 */
export class Over {
  /** Radians that it looks down more steeply than it would. */
  rise = 0;
  /** What share of the way back it stands. */
  reach = 1;
  /** Seconds since something was in the way. */
  #since = 9;

  reset(): void {
    this.rise = 0;
    this.reach = 1;
    this.#since = 9;
  }

  /** `at` says where the eye would be if it looked down at such an angle. */
  step(
    sees: Sees,
    o: Readonly<Vec3>,
    tip: number,
    at: (tip: number) => Readonly<Vec3>,
    dt: number,
    fresh: boolean,
  ): void {
    const most = Math.max(0, STEEPEST - tip);
    let rise = 0;
    let reach = 1;
    let best = free(sees, o, at(tip));
    if (best < 1) {
      this.#since = 0;
      for (let more = STEP; ; more += STEP) {
        const up = Math.min(more, most);
        const share = free(sees, o, at(tip + up));
        // Further up only if one really sees more from there.
        if (share > best + 0.08) {
          best = share;
          rise = up;
        }
        if (best >= 1 || up >= most) break;
      }
      if (best < 1) reach = clamp(best * 0.94, NEAREST, 1);
    } else this.#since += dt;
    if (fresh) {
      this.rise = rise;
      this.reach = reach;
      return;
    }
    const stays = this.#since < 0.5 && rise < this.rise;
    if (!stays) this.rise = damp(this.rise, rise, rise > this.rise ? 4.2 : 0.9, dt);
    this.reach = damp(this.reach, reach, reach < this.reach ? 6 : 1.1, dt);
  }
}
