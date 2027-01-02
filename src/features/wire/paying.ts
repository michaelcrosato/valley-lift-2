import { dist3, len3, sub3, vec3, type Vec3, type World } from '#kernel/index.ts';
import { push } from '#features/physics/api.ts';
import { Wire, WOUND } from './api.ts';
import { drumOf, guideOf, stands } from './drum.ts';

/** N for every metre of wire: what it weighs. */
const WEIGHS = 1;
/** A strap round the drum keeps the wire from running off by itself. So many N, and so many more for each m/s. */
const STRAP = { still: 170, running: 60 } as const;
/** Metres of it at which somebody says something, and at which Emil can hold it no longer. The gap takes 67. */
const LONG = 115;
const MOST = 155;

/** How deep a wire of this length hangs between two ends so far apart, metres. */
export const sagOf = (out: number, apart: number): number =>
  Math.sqrt(Math.max(0, (3 * apart * (out - apart)) / 8));

/** With so much pull at its ends a wire is so much longer than the way it goes. */
const longer = (apart: number, pull: number): number => (WEIGHS ** 2 * apart ** 3) / (24 * pull ** 2);

const from = vec3();
const way = vec3();
const force = vec3();

/** The end of the wire is made fast behind the drum. It runs off, and holds the drum back a little. */
export const payOut = (world: World): void => {
  const s = world.state(Wire);
  const { strung } = s;
  if (!strung?.tied || strung.last) return;
  const d = drumOf(world);
  // As long as it stands somewhere, nothing moves.
  if (!d || stands(d)) return;
  const to: Vec3 = strung.first;
  // It pulls at the side of the drum, so that this side comes round until it looks where the wire goes.
  guideOf(from, d);
  sub3(way, to, from);
  const apart = Math.max(0.5, len3(way));
  const v = d.body.v;
  const runs = Math.max(0, -(v.x * way.x + v.y * way.y + v.z * way.z) / apart);
  const strap = STRAP.still + STRAP.running * runs;
  const out = Math.max(strung.out, apart + longer(apart, strap));
  s.turned += (out - strung.out) / WOUND.radius;
  strung.out = out;
  // What has run off does not come back. Flying towards the end, one gets it all as a belly.
  const slack = strung.out - apart;
  const pull = Math.min(strap, WEIGHS * Math.sqrt(apart ** 3 / (24 * Math.max(1e-6, slack))));
  const dips = Math.min(1.2, (4 * sagOf(strung.out, apart)) / apart);
  const flat = Math.max(1e-3, Math.hypot(way.x, way.z));
  const lies = Math.atan2(way.y, flat) - dips;
  force.x = (way.x / flat) * Math.cos(lies) * pull;
  force.y = Math.sin(lies) * pull;
  force.z = (way.z / flat) * Math.cos(lies) * pull;
  push(d.body, force, from);
  if (!s.long && strung.out > LONG) {
    s.long = true;
    world.emit('wire:long', { out: strung.out });
  }
  if (strung.out > MOST) {
    world.emit('wire:off', { out: strung.out, tied: true });
    s.strung = null;
    s.long = false;
  }
};

/** How much wire it takes from one arm to the other when somebody has pulled it as tight as arms can. */
export const across = (a: Vec3, b: Vec3): number => {
  const apart = dist3(a, b);
  return apart + longer(apart, 330);
};
