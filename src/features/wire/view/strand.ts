import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep, type Vec3 } from '#kernel/index.ts';
import { sagOf } from '../paying.ts';

export interface Around {
  /** How high it is under a spot that is this high itself. */
  readonly floor: (x: number, z: number, y: number) => number;
  /** Which way the air goes at a spot, m/s. This one takes its time, so it is only asked now and then. */
  readonly wind: (out: Vec3, at: Vec3) => void;
  /** And what a rotor adds to that. */
  readonly wash: (out: { x: number; z: number }, x: number, y: number, z: number) => void;
}

/** Metres between two points while there is little of it. Whenever there are too many points, every other one goes. */
const FINEST = 0.25;
const MOST = 72;
const FEWEST = 16;
/** Off the ground by this much, metres. */
const THICK = 0.012;
const STEP = 1 / 120;
const PULLS = 6;
/** Copper is heavy for its thickness, so wind hardly moves it, 1/s. */
const DRAG = 0.3;
/** How much of its speed is left after a second on the ground. */
const LIES = 0.0003;
/** Two neighbours whose ground is further apart than this have the edge of something between them, metres. */
const EDGE = 1.5;
/** It hangs just as its length says while there is no more of it to spare than this, as a share of its way. */
const TAUT = { from: 1.004, until: 1.02 } as const;
/** The wind of so many points is worked out anew for each picture. */
const FRESH = 6;

/**
 * A long thin wire that runs off a drum. Its points stay where they are on the wire, counted from the end that came off
 * first, and new ones come in at the other. It hangs, swings, lies about, goes over edges, and falls when nobody holds it.
 * All of this is only for the eye: how long it is and what it pulls is worked out in the simulation.
 */
export class Strand {
  /** What is drawn, from the end that came off first to the other. */
  readonly points: Vector3[] = [];
  readonly #real: Vector3[] = [];
  readonly #was: Vector3[] = [];
  readonly #winds: Vec3[] = [];
  #piece = FINEST;
  #long = 0;
  #owed = 0;
  #turn = 0;
  /** The number of the last point before the spot where it is torn. */
  #torn: number | undefined;
  /** How far the wind has it swung out, metres for each metre it hangs down. */
  readonly #out = { x: 0, z: 0 };

  /** Metres of it. */
  get long(): number {
    return this.#long;
  }

  /** What there is of it in one piece: all of it, or the two halves. */
  get pieces(): readonly (readonly Vector3[])[] {
    const { points } = this;
    const at = this.#torn;
    return at === undefined ? [points] : [points.slice(0, at + 1), points.slice(at + 1)];
  }

  /** Something has gone through it there. The halves stay where they are held, and swing down. */
  tear({ x, y, z }: Vec3): void {
    v1.set(x, y, z);
    let least = Infinity;
    for (let i = 1; i + 2 < this.#real.length; i++) {
      const away = this.#real[i]!.distanceTo(v1) + this.#real[i + 1]!.distanceTo(v1);
      if (away < least) [least, this.#torn] = [away, i];
    }
  }

  /** Puts it between two spots the way it hangs once it is quiet. */
  lay(first: Vec3, last: Vec3, long: number, { floor }: Around): void {
    this.#long = long;
    this.#torn = undefined;
    this.#owed = 0;
    this.#piece = FINEST;
    while (long / this.#piece > MOST) this.#piece *= 2;
    const n = this.#count();
    for (const list of [this.points, this.#real, this.#was, this.#winds]) list.length = 0;
    const sag = Math.min(long / 2, sagOf(long, apart(first, last)));
    for (let i = 0; i <= n; i++) {
      const s = this.#share(i);
      const p = new Vector3(lerp(first.x, last.x, s), 0, lerp(first.z, last.z, s));
      const y = lerp(first.y, last.y, s);
      p.y = Math.max(y - 4 * sag * s * (1 - s), floor(p.x, p.z, y) + THICK);
      this.#real.push(p);
      this.#was.push(p.clone());
      this.points.push(p.clone());
      this.#winds.push({ x: 0, y: 0, z: 0 });
    }
  }

  /** So many metres of it, with its ends here now. An end is missing when nobody holds it. */
  frame(dt: number, first: Vec3 | undefined, last: Vec3 | undefined, long: number, around: Around): void {
    const real = this.#real;
    this.#owed = Math.min(this.#owed + dt, 0.1);
    const steps = Math.floor(this.#owed / STEP);
    this.#owed -= steps * STEP;
    this.#grow(long);
    const { floor } = around;
    const low = real.map((p) => floor(p.x, p.z, p.y) + THICK);
    const winds = this.#blow(around);
    const ends = [real[0]!.clone(), real.at(-1)!.clone()] as const;
    for (let k = 1; k <= steps; k++) {
      this.#move(low, winds);
      const pin = (): void => {
        if (first) real[0]!.lerpVectors(ends[0], v1.set(first.x, first.y, first.z), k / steps);
        if (last) real.at(-1)!.lerpVectors(ends[1], v1.set(last.x, last.y, last.z), k / steps);
      };
      for (let n = 0; n < PULLS; n++) {
        pin();
        this.#pull(n % 2 === 1, first !== undefined, last !== undefined);
        if (first) this.#reach(real[0]!, false);
        if (last) this.#reach(real.at(-1)!, true);
        for (const [i, p] of real.entries()) p.y = Math.max(p.y, low[i]!);
      }
      pin();
    }
    if (first) real[0]!.set(first.x, first.y, first.z);
    if (last) real.at(-1)!.set(last.x, last.y, last.z);
    this.#show(dt, first !== undefined && last !== undefined, winds, floor);
  }

  /** Where it is so many metres from the end that came off first, and which way it goes there. */
  at(metres: number, out: Vector3, way: Vector3): void {
    const { points } = this;
    const last = points.length - 1;
    let i = Math.min(last - 1, Math.max(0, Math.floor(metres / this.#piece)));
    if (i === this.#torn) i--;
    const [a, b] = [points[i]!, points[i + 1]!];
    const piece = i === last - 1 ? this.#long - i * this.#piece : this.#piece;
    way.subVectors(b, a);
    out.copy(a).addScaledVector(way, clamp01((metres - i * this.#piece) / Math.max(1e-3, piece)));
    way.normalize();
  }

  /** The number of its last point. */
  #count(): number {
    return Math.max(1, Math.ceil(this.#long / this.#piece - 1e-6));
  }
  /** How far along it a point is, from 0 to 1. */
  #share(i: number): number {
    return Math.min(1, (i * this.#piece) / this.#long);
  }

  /** What is new comes in at the last end, and what somebody pulls in goes there. */
  #grow(long: number): void {
    const lists = [this.#real, this.#was];
    this.#long = long;
    while (this.#count() > MOST) {
      this.#piece *= 2;
      for (const list of lists) for (let i = list.length - 2; i > 0; i--) if (i % 2 === 1) list.splice(i, 1);
      for (let i = this.#winds.length - 2; i > 0; i--) if (i % 2 === 1) this.#winds.splice(i, 1);
    }
    while (this.#piece > FINEST && this.#count() < FEWEST) {
      this.#piece /= 2;
      for (const list of lists)
        for (let i = list.length - 2; i > 0; i--)
          list.splice(i, 0, new Vector3().addVectors(list[i - 1]!, list[i]!).multiplyScalar(0.5));
      this.#winds.push(...this.#real.slice(this.#winds.length).map(() => ({ ...this.#winds.at(-1)! })));
    }
    const n = this.#count();
    for (const list of lists) {
      const end = list.at(-1)!;
      while (list.length - 1 > n) list.splice(-2, 1);
      while (list.length - 1 < n) list.splice(-1, 0, end.clone());
    }
    while (this.#winds.length > n + 1) this.#winds.pop();
    while (this.#winds.length < n + 1) this.#winds.push({ ...this.#winds.at(-1)! });
  }

  /** The air at each point of it. */
  #blow({ wind, wash }: Around): Vec3[] {
    const real = this.#real;
    for (let k = 0; k < FRESH; k++) {
      this.#turn = (this.#turn + 1) % real.length;
      wind(this.#winds[this.#turn]!, real[this.#turn]!);
    }
    return real.map((p, i) => {
      const w = { ...this.#winds[i]! };
      wash(w1, p.x, p.y, p.z);
      w.x += w1.x;
      w.z += w1.z;
      return w;
    });
  }

  #move(low: readonly number[], winds: readonly Vec3[]): void {
    const kept = LIES ** STEP;
    for (const [i, p] of this.#real.entries()) {
      const was = this.#was[i]!;
      const [vx, vy, vz] = [p.x - was.x, p.y - was.y, p.z - was.z];
      const w = winds[i]!;
      was.copy(p);
      if (p.y <= low[i]! + 0.004) {
        p.x += vx * kept;
        p.y += vy * kept - 9.81 * STEP * STEP;
        p.z += vz * kept;
      } else {
        const blown = Math.min(0.5, DRAG * STEP * (0.4 + 0.06 * Math.hypot(w.x, w.z)));
        p.x += vx + (w.x * STEP - vx) * blown;
        p.y += vy + (w.y * STEP - vy) * blown - 9.81 * STEP * STEP;
        p.z += vz + (w.z * STEP - vz) * blown;
      }
    }
  }

  /** It does not stretch: every two neighbours are pulled together again, from one end or from the other. */
  #pull(back: boolean, first: boolean, last: boolean): void {
    const real = this.#real;
    const n = real.length - 1;
    for (let k = 0; k < n; k++) {
      const i = back ? n - 1 - k : k;
      if (i === this.#torn) continue;
      const [a, b] = [real[i]!, real[i + 1]!];
      const piece = i === n - 1 ? this.#long - i * this.#piece : this.#piece;
      const d = a.distanceTo(b);
      if (d <= piece) continue;
      const [wa, wb] = [i === 0 && first ? 0 : 1, i === n - 1 && last ? 0 : 1];
      v1.subVectors(b, a).multiplyScalar((d - piece) / d / Math.max(1, wa + wb));
      if (wa) a.add(v1);
      if (wb) b.sub(v1);
    }
  }

  /** Nor is any of it further from an end that is held than there is wire between the two. */
  #reach(end: Vector3, back: boolean): void {
    const torn = this.#torn;
    for (const [i, p] of this.#real.entries()) {
      if (torn !== undefined && i > torn !== back) continue;
      const way = back ? this.#long - Math.min(this.#long, i * this.#piece) : i * this.#piece;
      const d = p.distanceTo(end);
      if (d > way && d > 1e-6 && way > 0) p.lerpVectors(end, p, way / d);
    }
  }

  /** With hardly any of it to spare it hangs in the one curve that its length allows, and the wind swings all of that. */
  #show(dt: number, held: boolean, winds: readonly Vec3[], floor: Around['floor']): void {
    const real = this.#real;
    const [a, b] = [real[0]!, real.at(-1)!];
    const far = Math.max(0.01, a.distanceTo(b));
    const whole = held && this.#torn === undefined;
    const taut = whole && far > 2 ? 1 - smoothstep(TAUT.from, TAUT.until, this.#long / far) : 0;
    const mid = winds[winds.length >> 1]!;
    const ease = 1 - Math.exp(-1.6 * dt);
    this.#out.x += (mid.x * Math.abs(mid.x) * 0.0022 - this.#out.x) * ease;
    this.#out.z += (mid.z * Math.abs(mid.z) * 0.0022 - this.#out.z) * ease;
    const sag = sagOf(this.#long, far);
    this.points.length = Math.min(this.points.length, real.length);
    while (this.points.length < real.length) this.points.push(new Vector3());
    for (const [i, p] of real.entries()) {
      const out = this.points[i]!.copy(p);
      if (taut <= 0) continue;
      const s = this.#share(i);
      const down = 4 * sag * s * (1 - s);
      v1.lerpVectors(a, b, s);
      v1.x += down * this.#out.x;
      v1.z += down * this.#out.z;
      v1.y -= down;
      v1.y = Math.max(v1.y, floor(v1.x, v1.z, v1.y + 0.3) + THICK);
      out.lerp(v1, taut);
    }
    this.#over(floor);
  }

  /** Where it goes over the edge of something it lies on the edge, and not in the stone. */
  #over(floor: Around['floor']): void {
    const { points } = this;
    for (let i = 0; i + 1 < points.length; i++) {
      if (i === this.#torn) continue;
      const [a, b] = [points[i]!, points[i + 1]!];
      const top = Math.max(a.y, b.y) + 0.5;
      const [ga, gb] = [floor(a.x, a.z, top), floor(b.x, b.z, top)];
      if (Math.abs(ga - gb) < EDGE) continue;
      const high = Math.max(ga, gb);
      // The last spot that is still on it.
      let [on, off] = ga > gb ? [0, 1] : [1, 0];
      for (let k = 0; k < 6; k++) {
        const t = (on + off) / 2;
        if (floor(lerp(a.x, b.x, t), lerp(a.z, b.z, t), top) > high - 0.4) on = t;
        else off = t;
      }
      const under = high + THICK - lerp(a.y, b.y, on);
      if (under <= 0) continue;
      const share = (1 - on) ** 2 + on ** 2;
      a.y += (under * (1 - on)) / share;
      b.y += (under * on) / share;
    }
  }
}

const v1 = new Vector3();
const w1 = { x: 0, z: 0 };
const apart = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
