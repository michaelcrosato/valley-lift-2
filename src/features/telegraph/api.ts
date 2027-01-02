import {
  clamp01,
  defineRegistry,
  defineService,
  defineState,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { endsOf, PIN_HEIGHT, sagOf, WIRES, type Line, type Pole } from '#world/line.ts';
import type { Strung } from '#features/places/api.ts';

export interface TelegraphService {
  readonly line: Line;
  /** The wires that are up now, one bit for each, span by span. */
  readonly up: Uint8Array;
  /** Which of them somebody has joined up again. Words go through those. */
  readonly live: Uint8Array;
  /**
   * What stands in for each broken pole, and how far it has got: 0 is nothing, just over that it lies ready in the grass
   * with its foot against the stump, and at 1 it stands.
   */
  readonly raised: Float32Array;
  /** Poles that somebody has seen to, and marked with a strip of cloth. */
  readonly seen: Uint8Array;
  /** Goes up whenever a wire comes down or goes up, or something is done to a pole. */
  changes: number;
}
export const Telegraph = defineService<TelegraphService>('telegraph');

/** A wire from here to there, and how far it hangs through in the middle, metres. */
export interface Strand {
  /** What a `telegraph:cut` calls it. */
  readonly id: string;
  readonly from: Vec3;
  readonly to: Vec3;
  readonly sag: number;
  /** Whoever has put it up draws it too. */
  readonly drawn?: true;
  /** It is made of hemp. Nobody talks over it, and it does not spark. */
  readonly rope?: true;
}
/**
 * Wires that are no part of the row along the road. A helicopter can run into them like into the others. Who has put one
 * up listens to `telegraph:cut` and takes it down.
 */
export const STRANDS = defineRegistry<(world: World) => readonly Strand[]>('telegraph.strands');

/** One of the wires along the road. */
export interface Wired extends Strand {
  readonly span: number;
  readonly wire: number;
}

/** A wire a helicopter has run into, and not broken yet. */
export interface Caught {
  readonly craft: Entity;
  readonly id: string;
  /** Where the wire was touched, in the world, and which way it is being pushed. */
  readonly at: Vec3;
  readonly way: Vec3;
  /** The same spot on the helicopter, in its own axes. */
  readonly on: Vec3;
  /** How fast it was going then, m/s. */
  readonly speed: number;
}

/** What has become of the wires. */
export interface WiresData {
  /** The bits that were cut, by where the span stands. */
  readonly cut: Record<string, number>;
  /** And those that somebody has joined up, whether they are up at the moment or not. */
  readonly live: Record<string, number>;
  /** Where new poles lie ready, or stand, or are on their way up. */
  readonly raised: Record<string, number>;
  /** Where the poles stand that somebody has seen to. */
  readonly seen: Record<string, 1>;
  /** How many wires you have cut. */
  count: number;
  caught: Caught[];
}
export const Wires = defineState<WiresData>(
  'telegraph.wires',
  () => ({ cut: {}, live: {}, raised: {}, seen: {}, count: 0, caught: [] }),
  { version: 2, migrate: (old) => ({ ...(old as WiresData), live: {}, raised: {}, seen: {}, caught: [] }) },
);

/** The name a span is saved under: where it is, so that a saved game survives changes to the line elsewhere. */
export const nameOf = (line: Line, i: number): string => {
  const { from, to } = line.spans[i]!;
  const a = line.poles[from]!;
  const b = line.poles[to]!;
  return `${Math.round((a.x + b.x) / 2)},${Math.round((a.z + b.z) / 2)}`;
};
const poleName = ({ x, z }: Pole): string => `${Math.round(x)},${Math.round(z)}`;

const strung = new WeakMap<Line, readonly (readonly Wired[])[]>();
/** Every wire along the road, up or not, span by span. */
export const wiresOf = (line: Line): readonly (readonly Wired[])[] => {
  let all = strung.get(line);
  if (!all) {
    all = line.spans.map((s, span) =>
      Array.from({ length: WIRES }, (_, wire) => {
        const [from, to] = endsOf(line, s, wire);
        return { id: `${nameOf(line, span)} ${wire}`, from, to, sag: sagOf(s, wire), span, wire };
      }),
    );
    strung.set(line, all);
  }
  return all;
};

/** Works out anew what is up of a span, and what of it carries words. */
export const look = (world: World, span: number): void => {
  const t = world.use(Telegraph);
  const s = world.state(Wires);
  const name = nameOf(t.line, span);
  const live = s.live[name] ?? 0;
  t.up[span] = (t.line.spans[span]!.up | live) & ~(s.cut[name] ?? 0);
  t.live[span] = live & t.up[span];
  t.changes++;
};

/**
 * Somebody on top of a pole, `at`, puts a wire of a span up, or joins one that is up already to the last. From now on words
 * go through it.
 */
export const join = (world: World, span: number, wire: number, at: number): void => {
  const s = world.state(Wires);
  const { line, up } = world.use(Telegraph);
  const name = nameOf(line, span);
  const bit = 1 << wire;
  const down = (up[span]! & bit) === 0;
  s.live[name] = (s.live[name] ?? 0) | bit;
  const cut = (s.cut[name] ?? 0) & ~bit;
  if (cut) s.cut[name] = cut;
  else Reflect.deleteProperty(s.cut, name);
  look(world, span);
  world.emit('telegraph:joined', { span, wire, at, down });
};
/** Somebody has laid a new pole beside a broken one, or has got it up so far: 1 is all the way. */
export const raise = (world: World, pole: number, share: number): void => {
  const t = world.use(Telegraph);
  const p = t.line.poles[pole]!;
  if (!p.broken || t.raised[pole] === share) return;
  world.state(Wires).raised[poleName(p)] = share;
  t.raised[pole] = share;
  t.changes++;
};
/** Metres along it from the foot of a pole to its top. */
const TALL = 7.3;
/**
 * How far it leans from upright then, radians. It goes up along the line, towards the pole after it, and lies as the
 * ground there does. `height` is that of the ground.
 */
export const tiltOf = (p: Pole, share: number, height: (x: number, z: number) => number): number => {
  const tip = height(p.x + Math.sin(p.turn) * TALL, p.z + Math.cos(p.turn) * TALL);
  const rest = Math.PI / 2 - Math.atan2(tip - p.y + 0.1, TALL);
  return rest * (1 - clamp01(share));
};
/** Somebody has seen to a pole, and ties a strip of cloth to it. */
export const seeTo = (world: World, pole: number): void => {
  const t = world.use(Telegraph);
  if (t.seen[pole]) return;
  raise(world, pole, 1);
  world.state(Wires).seen[poleName(t.line.poles[pole]!)] = 1;
  t.seen[pole] = 1;
  t.changes++;
  world.emit('telegraph:seen', { pole });
};
export const isSeen = ({ seen }: WiresData, p: Pole): boolean => poleName(p) in seen;
export const raisedOf = ({ raised }: WiresData, p: Pole): number => raised[poleName(p)] ?? 0;

/** A wire that words went through, and that has come down since. */
export const fallen = (world: World): Wired[] => {
  const { line, up } = world.use(Telegraph);
  const { live } = world.state(Wires);
  return wiresOf(line).flatMap((of, span) => {
    const down = (live[nameOf(line, span)] ?? 0) & ~up[span]!;
    return down ? of.filter((w) => down & (1 << w.wire)) : [];
  });
};

/** From one pole to another, and by which wire. */
export interface Leg {
  readonly span: number;
  readonly wire: number;
  /** The pole it leads to, and the insulator there. */
  readonly pole: number;
  readonly pin: number;
}
/** The way along the line from one pole to another, always from an insulator to the next, beginning at this one. */
export const legs = (line: Line, from: number, to: number, pin: number): Leg[] => {
  // Which span leads to each pole, on the shortest way there.
  const by = new Map<number, number>([[from, -1]]);
  for (const at of by.keys()) {
    if (at === to) break;
    for (const [i, s] of line.spans.entries()) {
      const next = s.from === at ? s.to : s.to === at ? s.from : undefined;
      if (next !== undefined && !by.has(next)) by.set(next, i);
    }
  }
  const way: number[] = [];
  for (let at = to; at !== from;) {
    const span = by.get(at);
    if (span === undefined) return [];
    way.unshift(span);
    const s = line.spans[span]!;
    at = s.from === at ? s.to : s.from;
  }
  let pole = from;
  return way.map((span) => {
    const s = line.spans[span]!;
    // Where two poles are turned against each other, the insulators are counted from the other side.
    const same = Math.cos(line.poles[s.from]!.turn - line.poles[s.to]!.turn) >= 0;
    const other = same ? pin : WIRES - 1 - pin;
    const wire = s.from === pole ? pin : other;
    pole = s.from === pole ? s.to : s.from;
    pin = other;
    return { span, wire, pole, pin };
  });
};

/** From one pole to the next, wherever a wire is up between them, and whatever else is strung. */
export const stretches = function* (world: World, x: number, z: number, reach: number): Iterable<Strung> {
  const { line, up } = world.use(Telegraph);
  const top = ({ x, y, z }: Pole): Vec3 => ({ x, y: y + PIN_HEIGHT, z });
  for (let i = 0; i < line.spans.length; i++) {
    const s = line.spans[i]!;
    const a = line.poles[s.from]!;
    const b = line.poles[s.to]!;
    // Nearly all of them are far away, whichever way one measures it.
    const most = Math.abs(b.x - a.x) + Math.abs(b.z - a.z) + reach;
    if (!up[i] || Math.abs(a.x - x) > most || Math.abs(a.z - z) > most) continue;
    const half = Math.hypot(b.x - a.x, b.z - a.z) / 2;
    if (Math.hypot((a.x + b.x) / 2 - x, (a.z + b.z) / 2 - z) < half + reach)
      yield { from: top(a), to: top(b) };
  }
  for (const strands of world.content(STRANDS).values()) yield* strands(world);
};

/** Metres from a spot to the nearest stretch that still has wires, seen from above, and how high they hang. */
export const wiresNear = (world: World, x: number, z: number): { away: number; top: number } | undefined => {
  const t = world.maybe(Telegraph);
  if (!t) return undefined;
  const { line, up } = t;
  let best: { away: number; top: number } | undefined;
  for (const [i, s] of line.spans.entries()) {
    if (!up[i]) continue;
    const a = line.poles[s.from]!;
    const b = line.poles[s.to]!;
    if (Math.abs(a.x - x) + Math.abs(a.z - z) > 400) continue;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const f = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    const away = Math.hypot(x - a.x - dx * f, z - a.z - dz * f);
    if (!best || away < best.away) best = { away, top: a.y + (b.y - a.y) * f + PIN_HEIGHT };
  }
  return best;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somebody on top of the pole `at` has joined up a wire. It was `down` before, and has come up from the ground. */
    'telegraph:joined': { span: number; wire: number; at: number; down: boolean };
    /** Somebody has seen to a pole. */
    'telegraph:seen': { pole: number };
    /** A wire has got hold of a helicopter, or slipped off it again. */
    'telegraph:caught': { craft: Entity; id: string; x: number; y: number; z: number };
    'telegraph:slipped': { craft: Entity; id: string };
    /** It broke. `live` if words went through it, `by` what broke it, `count` how many wires that makes. */
    'telegraph:cut': {
      craft: Entity;
      id: string;
      live: boolean;
      rope: boolean;
      x: number;
      y: number;
      z: number;
      by: 'body' | 'rotor';
      speed: number;
      count: number;
    };
  }
}
