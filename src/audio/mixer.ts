import { clamp, type Vec3 } from '#kernel/index.ts';
import type { GroundKind } from '#world/terrain.ts';
import { burst, filter, mix, RATE, samples, strength, type Samples } from './dsp.ts';

/** `world` stops with the clock. `radio` has its own volume. `ui` is always heard. */
export type Bus = 'world' | 'radio' | 'ui';

/** Moves a setting smoothly, so it never clicks. `seconds` is how long it takes to get most of the way. */
export const glide = (p: AudioParam, to: number, now: number, seconds = 0.05): void => {
  // Skipping what would not be heard keeps the browser's list of changes short.
  const last = targets.get(p);
  if (last !== undefined && Math.abs(last - to) <= Math.abs(last) * 0.002) return;
  targets.set(p, to);
  p.setTargetAtTime(to, now, seconds);
};
const targets = new WeakMap<AudioParam, number>();

/** Somewhere a sound comes from. Connect sources to `in`. */
export class Spot {
  readonly at: Vec3 = { x: 0, y: 0, z: 0 };
  readonly in: GainNode;
  /** Metres within which it is at full strength, and beyond which it is not heard at all. */
  near: number;
  reach: number;
  readonly #ctx: BaseAudioContext;
  readonly #dull: BiquadFilterNode;
  readonly #gain: GainNode;
  readonly #pan: StereoPannerNode;

  constructor(ctx: BaseAudioContext, to: AudioNode, near: number, reach: number) {
    this.#ctx = ctx;
    this.near = near;
    this.reach = reach;
    this.in = ctx.createGain();
    this.#dull = ctx.createBiquadFilter();
    this.#dull.type = 'lowpass';
    this.#gain = ctx.createGain();
    this.#gain.gain.value = 0;
    this.#pan = ctx.createStereoPanner();
    this.in.connect(this.#dull).connect(this.#gain).connect(this.#pan).connect(to);
  }

  place(x: number, y: number, z: number): void {
    this.at.x = x;
    this.at.y = y;
    this.at.z = z;
  }

  /** How it is heard from an ear at `ear` whose right hand side is `right`. */
  hear(ear: Vec3, right: Vec3): void {
    const h = heard(this.at, ear, right, this.near, this.reach);
    const now = this.#ctx.currentTime;
    glide(this.#gain.gain, h.gain, now);
    glide(this.#pan.pan, h.pan, now);
    glide(this.#dull.frequency, h.dull, now);
  }
}

/** Loudness, side and dullness of something at a distance. Far sounds lose their treble to the air. */
export const heard = (
  at: Vec3,
  ear: Vec3,
  right: Vec3,
  near: number,
  reach: number,
): { gain: number; pan: number; dull: number } => {
  const x = at.x - ear.x;
  const y = at.y - ear.y;
  const z = at.z - ear.z;
  const d = Math.hypot(x, y, z);
  const fade = d >= reach ? 0 : 1 - (d / reach) ** 4;
  const side = d > 0.1 ? (x * right.x + y * right.y + z * right.z) / d : 0;
  return {
    gain: (near / Math.max(near, d)) * fade,
    pan: 0.8 * side * Math.min(1, d / near),
    dull: Math.max(500, 20000 * Math.exp(-d / 420)),
  };
};

/** Metres a second. */
const SOUND = 343;

/** What part of a sound each kind of ground gives back, and up to what pitch. Grass and snow swallow most of it. */
const GIVES: Readonly<Record<GroundKind, readonly [much: number, hertz: number]>> = {
  water: [0.75, 9000],
  rock: [0.62, 7000],
  gravel: [0.58, 4500],
  dirt: [0.5, 3200],
  grass: [0.42, 1500],
  forest: [0.2, 800],
  snow: [0.14, 600],
};

/** How much further it is from one place to another by way of the ground, in metres, where that is flat and `ground` high. */
export const detour = (from: Vec3, to: Vec3, ground: number): number => {
  const flat = (from.x - to.x) ** 2 + (from.z - to.z) ** 2;
  const a = Math.max(0, from.y - ground);
  const b = Math.max(0, to.y - ground);
  return Math.sqrt(flat + (a + b) ** 2) - Math.sqrt(flat + (a - b) ** 2);
};

/**
 * The same sound a second time, off the ground and a moment later. The two blend, and the blend slides up in pitch as
 * something comes down: that is how you hear that a helicopter is about to land.
 */
export class Bounce {
  readonly #ctx: BaseAudioContext;
  readonly #delay: DelayNode;
  readonly #dull: BiquadFilterNode;
  readonly #gain: GainNode;

  constructor(ctx: BaseAudioContext, from: AudioNode, to: AudioNode) {
    this.#ctx = ctx;
    this.#delay = ctx.createDelay(0.4);
    this.#dull = ctx.createBiquadFilter();
    this.#dull.type = 'lowpass';
    this.#gain = ctx.createGain();
    this.#gain.gain.value = 0;
    from.connect(this.#delay).connect(this.#dull).connect(this.#gain).connect(to);
  }

  /** How much further it goes by way of the ground, in metres, how far it is without, and what the ground is. */
  set(further: number, straight: number, off: GroundKind): void {
    const now = this.#ctx.currentTime;
    const [much, hertz] = GIVES[off];
    // Beyond that it would be an echo, and those have their own place.
    const near = clamp(1 - further / 55, 0, 1);
    glide(this.#delay.delayTime, clamp(further / SOUND, 0, 0.4), now, 0.06);
    glide(this.#dull.frequency, hertz, now, 0.2);
    glide(this.#gain.gain, much * near * (straight / Math.max(1, straight + further)), now, 0.1);
  }
}

/** Something that goes on and on. It is silent until told otherwise. */
export class Loop {
  readonly #ctx: BaseAudioContext;
  readonly #source: AudioBufferSourceNode;
  readonly #gain: GainNode;

  constructor(ctx: BaseAudioContext, sound: AudioBuffer, to: AudioNode, when: number, from: number) {
    this.#ctx = ctx;
    this.#gain = ctx.createGain();
    this.#gain.gain.value = 0;
    this.#source = ctx.createBufferSource();
    this.#source.buffer = sound;
    this.#source.loop = true;
    this.#source.connect(this.#gain).connect(to);
    this.#source.start(when, from);
  }

  /** How loud, and how fast it is played: 1 is as it was made. */
  set(gain: number, speed = 1, seconds = 0.05): void {
    const now = this.#ctx.currentTime;
    glide(this.#gain.gain, gain, now, seconds);
    glide(this.#source.playbackRate, Math.max(0.001, speed), now, seconds);
  }

  stop(): void {
    this.#source.stop();
    this.#source.disconnect();
    this.#gain.disconnect();
  }
}

export interface Shot {
  readonly gain?: number;
  readonly speed?: number;
  /** Seconds from now. */
  readonly after?: number;
  readonly bus?: Bus;
  /** Where it happens. Without a place it is heard in the middle. */
  readonly at?: Vec3;
  readonly near?: number;
  readonly reach?: number;
  /** How much of it comes back off the hills. */
  readonly echo?: number;
}

/** What a valley gives back: a few hillsides at different distances, each later, longer and duller than the last. */
const hillsides = (): [Samples, Samples] => {
  const side = (seed: number, walls: readonly (readonly [number, number])[]): Samples => {
    const x = samples(2.6);
    walls.forEach(([after, gain], i) => {
      const long = 0.09 + after * 0.16;
      const one = burst(long * 4, seed + i, {
        from: 90,
        to: 2600 / (1 + after * 2.2),
        dies: long,
        rise: long * 0.6,
      });
      // An echo gives back what it gets once for each of its samples, so it is their sum that has to be small.
      mix(x, one, (0.3 * gain) / (strength(one) * Math.sqrt(one.length)), Math.round(after * RATE));
    });
    return filter(x, 'high', 80, 0.707, false);
  };
  return [
    side(101, [
      [0.31, 1],
      [0.62, 0.62],
      [1.04, 0.4],
      [1.6, 0.2],
    ]),
    side(202, [
      [0.38, 0.9],
      [0.55, 0.66],
      [1.21, 0.36],
      [1.72, 0.18],
    ]),
  ];
};
let hills: [Samples, Samples] | undefined;
/** Worked out ahead of time, while the game loads. */
export const makeHills = (): void => void (hills ??= hillsides());

/** Everything between the sounds and the loudspeakers. */
export class Mixer {
  readonly ctx: BaseAudioContext;
  readonly bus: Readonly<Record<Bus, GainNode>>;
  /** What is sent here comes back off the hillsides a moment later. */
  readonly echo: GainNode;
  readonly #master: GainNode;
  readonly #aside: GainNode;
  readonly #spots = new Set<Spot>();
  readonly #ear: Vec3 = { x: 0, y: 0, z: 0 };
  readonly #right: Vec3 = { x: 1, y: 0, z: 0 };
  readonly #walls: { delay: DelayNode; gain: GainNode }[] = [];

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    this.#master = ctx.createGain();
    this.#master.connect(ctx.destination);
    // Catches the odd peak, so that a crash is loud but never crackles.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.knee.value = 8;
    limit.ratio.value = 12;
    limit.attack.value = 0.003;
    limit.release.value = 0.16;
    limit.connect(this.#master);
    const bus = (to: AudioNode = limit): GainNode => {
      const g = ctx.createGain();
      g.connect(to);
      return g;
    };
    this.#aside = bus();
    this.bus = { world: bus(this.#aside), radio: bus(), ui: bus() };

    this.echo = ctx.createGain();
    const valley = ctx.createConvolver();
    valley.normalize = false;
    makeHills();
    // This one kind of node will not convert. Where a browser insists on its own rate there is no echo.
    if (ctx.sampleRate === RATE) valley.buffer = this.buffer(hills!);
    this.echo.connect(valley).connect(this.bus.world);

    // Two walls close by, left and right, for flying through a gorge.
    const both = ctx.createChannelMerger(2);
    for (const side of [0, 1]) {
      const delay = ctx.createDelay(2);
      delay.delayTime.value = 0.4;
      const dull = ctx.createBiquadFilter();
      dull.type = 'lowpass';
      dull.frequency.value = 1500;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      this.echo.connect(delay).connect(dull).connect(gain).connect(both, 0, side);
      this.#walls.push({ delay, gain });
    }
    both.connect(this.bus.world);
  }

  buffer(channels: readonly Samples[]): AudioBuffer {
    const b = this.ctx.createBuffer(channels.length, channels[0]!.length, RATE);
    channels.forEach((c, i) => b.copyToChannel(c, i));
    return b;
  }

  volume(to: number): void {
    // The ear hears doubling, not adding.
    glide(this.#master.gain, to * to, this.ctx.currentTime);
  }

  /** Turns the world down while somebody talks, so that you hear them over the engine. */
  makeWay(talking: boolean): void {
    glide(this.#aside.gain, talking ? 0.6 : 1, this.ctx.currentTime, talking ? 0.06 : 0.35);
  }

  /** `near` metres away it is at full strength; past `reach` it is not heard. */
  spot(near: number, reach: number, bus: Bus = 'world'): Spot {
    const s = new Spot(this.ctx, this.bus[bus], near, reach);
    this.#spots.add(s);
    return s;
  }

  /** What goes into `from` comes out at `to` once more, by way of the ground. */
  bounce(from: AudioNode, to: AudioNode): Bounce {
    return new Bounce(this.ctx, from, to);
  }

  /** `when` starts it at the same instant as others, so they keep in step. */
  loop(sound: AudioBuffer, to: AudioNode, when = this.ctx.currentTime, from = 0): Loop {
    return new Loop(this.ctx, sound, to, when, from);
  }

  /** Plays something once. */
  shot(sound: AudioBuffer, o: Shot = {}): void {
    const { ctx } = this;
    const source = ctx.createBufferSource();
    source.buffer = sound;
    source.playbackRate.value = o.speed ?? 1;
    const gain = ctx.createGain();
    let last: AudioNode = gain;
    let loud = o.gain ?? 1;
    if (o.at) {
      const h = heard(o.at, this.#ear, this.#right, o.near ?? 12, o.reach ?? 500);
      loud *= h.gain;
      if (loud < 0.0005) return;
      const dull = ctx.createBiquadFilter();
      dull.type = 'lowpass';
      dull.frequency.value = h.dull;
      const pan = ctx.createStereoPanner();
      pan.pan.value = h.pan;
      last = gain.connect(dull).connect(pan);
    }
    gain.gain.value = loud;
    source.connect(gain);
    last.connect(this.bus[o.bus ?? 'world']);
    if (o.echo) {
      const send = ctx.createGain();
      send.gain.value = o.echo;
      last.connect(send).connect(this.echo);
      source.onended = () => {
        last.disconnect();
        send.disconnect();
      };
    } else source.onended = () => last.disconnect();
    source.start(ctx.currentTime + (o.after ?? 0));
  }

  /** How far away the rock is on either side, in metres. */
  walls(left: number, right: number): void {
    const now = this.ctx.currentTime;
    [left, right].forEach((d, i) => {
      const w = this.#walls[i]!;
      glide(w.gain.gain, d < 230 ? 0.55 * (1 - d / 230) ** 1.2 : 0, now, 0.15);
      if (d < 230) glide(w.delay.delayTime, Math.max(0.03, (2 * d) / SOUND), now, 0.2);
    });
  }

  /** Once a frame: where the listener is, and which way is right. */
  listen(ear: Vec3, right: Vec3): void {
    Object.assign(this.#ear, { x: ear.x, y: ear.y, z: ear.z });
    Object.assign(this.#right, { x: right.x, y: right.y, z: right.z });
    for (const s of this.#spots) s.hear(this.#ear, this.#right);
  }

  get ear(): Vec3 {
    return this.#ear;
  }
}
