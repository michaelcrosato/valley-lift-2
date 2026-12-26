/**
 * Plain vectors and quaternions for the simulation. They are bare objects, so they save as JSON and three.js can
 * copy from them, but nothing here depends on three.js.
 *
 * Axes everywhere: +x east, +y up, +z south. A vehicle at rest with no rotation faces north (-z).
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const quat = (x = 0, y = 0, z = 0, w = 1): Quat => ({ x, y, z, w });

export const set3 = (o: Vec3, x: number, y: number, z: number): Vec3 => {
  o.x = x;
  o.y = y;
  o.z = z;
  return o;
};
export const copy3 = (o: Vec3, a: Readonly<Vec3>): Vec3 => set3(o, a.x, a.y, a.z);
export const add3 = (o: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 =>
  set3(o, a.x + b.x, a.y + b.y, a.z + b.z);
export const sub3 = (o: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 =>
  set3(o, a.x - b.x, a.y - b.y, a.z - b.z);
export const scale3 = (o: Vec3, a: Readonly<Vec3>, s: number): Vec3 => set3(o, a.x * s, a.y * s, a.z * s);
/** o = a + b * s */
export const addScaled3 = (o: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>, s: number): Vec3 =>
  set3(o, a.x + b.x * s, a.y + b.y * s, a.z + b.z * s);
export const dot3 = (a: Readonly<Vec3>, b: Readonly<Vec3>): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross3 = (o: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 =>
  set3(o, a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const len3 = (a: Readonly<Vec3>): number => Math.hypot(a.x, a.y, a.z);
export const dist3 = (a: Readonly<Vec3>, b: Readonly<Vec3>): number =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** Distance over the ground, ignoring height. */
export const distXZ = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);
export const norm3 = (o: Vec3, a: Readonly<Vec3>): Vec3 => {
  const l = len3(a);
  return l > 1e-9 ? scale3(o, a, 1 / l) : set3(o, 0, 0, 0);
};
export const lerp3 = (o: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>, t: number): Vec3 =>
  set3(o, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);

/** Turns a vector from an object's own axes into world axes. */
export const rotate3 = (o: Vec3, q: Readonly<Quat>, v: Readonly<Vec3>): Vec3 => {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return set3(
    o,
    v.x + q.w * tx + q.y * tz - q.z * ty,
    v.y + q.w * ty + q.z * tx - q.x * tz,
    v.z + q.w * tz + q.x * ty - q.y * tx,
  );
};

/** Turns a vector from world axes into an object's own axes. */
export const unrotate3 = (o: Vec3, q: Readonly<Quat>, v: Readonly<Vec3>): Vec3 => {
  const x = -q.x;
  const y = -q.y;
  const z = -q.z;
  const tx = 2 * (y * v.z - z * v.y);
  const ty = 2 * (z * v.x - x * v.z);
  const tz = 2 * (x * v.y - y * v.x);
  return set3(
    o,
    v.x + q.w * tx + y * tz - z * ty,
    v.y + q.w * ty + z * tx - x * tz,
    v.z + q.w * tz + x * ty - y * tx,
  );
};

export const copyQ = (o: Quat, a: Readonly<Quat>): Quat => {
  o.x = a.x;
  o.y = a.y;
  o.z = a.z;
  o.w = a.w;
  return o;
};

export const normQ = (o: Quat): Quat => {
  const l = Math.hypot(o.x, o.y, o.z, o.w) || 1;
  o.x /= l;
  o.y /= l;
  o.z /= l;
  o.w /= l;
  return o;
};

/** Blends two orientations the short way round. Good enough for the small steps between simulation ticks. */
export const nlerpQ = (o: Quat, a: Readonly<Quat>, b: Readonly<Quat>, t: number): Quat => {
  const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1;
  o.x = a.x + (b.x * s - a.x) * t;
  o.y = a.y + (b.y * s - a.y) * t;
  o.z = a.z + (b.z * s - a.z) * t;
  o.w = a.w + (b.w * s - a.w) * t;
  return normQ(o);
};

/** Compass heading in radians, clockwise from north, to a rotation about the up axis. */
/** First turned by b, then by a. */
export const mulQ = (a: Readonly<Quat>, b: Readonly<Quat>): Quat => ({
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
});

export const headingToQuat = (heading: number): Quat =>
  quat(0, Math.sin(-heading / 2), 0, Math.cos(-heading / 2));

/** The compass heading an orientation faces: 0 north, +PI/2 east. */
export const quatToHeading = (q: Readonly<Quat>): number => {
  // The object's forward axis (-z) in world space, flattened.
  const fx = -2 * (q.x * q.z + q.w * q.y);
  const fz = -(1 - 2 * (q.x * q.x + q.y * q.y));
  return Math.atan2(fx, -fz);
};
