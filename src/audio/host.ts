import { effect } from '@preact/signals';
import { Vector3 } from 'three';
import type { GameEvent, Simulation } from '#kernel/index.ts';
import { clockStopped } from '#ui/screens.ts';
import { settings } from '#ui/settings.ts';
import { onUiSound, type UiSound } from '#ui/sounds.ts';
import type { Frame } from '#view/feature.ts';
import type { Stage } from '#view/stage.ts';
import { clicks } from './clicks.ts';
import { RATE, type Samples } from './dsp.ts';
import type { AudioFeature, SoundPart } from './feature.ts';
import { glide, makeHills, Mixer } from './mixer.ts';
import { silent } from './state.ts';

export interface AudioHost {
  frame(f: Frame): void;
  event(e: GameEvent): void;
  reset(): void;
}

/** What the browser counts as the player touching something. Controller buttons are not among them. */
const TOUCHES = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'] as const;

/** Makes the features' sounds, opens the loudspeakers when the browser lets it, and hands frames and events on. */
export class Sound implements AudioHost {
  readonly #features: readonly AudioFeature[];
  readonly #where: { readonly stage: Stage; readonly sim: Simulation };
  readonly #made = new Map<string, readonly Samples[]>();
  /** Features that keep quiet. For the recorder, which wants to know what one of them adds. */
  readonly without = new Set<string>();
  #parts: SoundPart[] = [];
  #mix: Mixer | undefined;
  readonly #right = new Vector3();

  constructor(features: readonly AudioFeature[], where: { readonly stage: Stage; readonly sim: Simulation }) {
    this.#features = features;
    this.#where = where;
  }

  /** Works out every sound. It takes about a second, so it lets go of the page after each. */
  async make(): Promise<void> {
    const pause = (): Promise<void> => new Promise((next) => setTimeout(next));
    for (const f of this.#features)
      for (const [name, make] of Object.entries(f.sounds ?? {})) {
        const s = make();
        this.#made.set(`${f.id}/${name}`, s instanceof Float32Array ? [s] : s);
        await pause();
      }
    for (const [name, make] of Object.entries(clicks)) this.#made.set(`ui/${name}`, [make()]);
    makeHills();
  }

  /** Waits for the player to touch something, then turns the sound on. */
  wait(): void {
    const start = (): void => {
      const ctx = (this.#mix?.ctx ??
        this.open(new AudioContext({ latencyHint: 'interactive', sampleRate: RATE })).ctx) as AudioContext;
      if (ctx.state !== 'running' && !document.hidden) void ctx.resume();
      silent.value = ctx.state === 'suspended';
    };
    for (const t of TOUCHES) addEventListener(t, start, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      const ctx = this.#mix?.ctx as AudioContext | undefined;
      if (document.hidden) void ctx?.suspend();
      else void ctx?.resume();
    });
  }

  /** Builds everything on a set of loudspeakers, or on a recording. */
  open(ctx: BaseAudioContext): Mixer {
    const mix = (this.#mix = new Mixer(ctx));
    ctx.onstatechange = () => (silent.value = ctx.state !== 'running');
    const taps = new Map<UiSound, AudioBuffer>();
    for (const name of Object.keys(clicks) as UiSound[])
      taps.set(name, mix.buffer(this.#made.get(`ui/${name}`)!));
    onUiSound((s) => mix.shot(taps.get(s)!, { bus: 'ui', gain: 0.22 }));
    const where = this.#where;
    const heard = this.#features.filter((f) => !this.without.has(f.id));
    this.#parts = heard.map((f) => {
      const buffers = new Map<string, AudioBuffer>();
      return f.create({
        mix,
        sound: (name) => {
          let b = buffers.get(name);
          if (!b) buffers.set(name, (b = mix.buffer(this.#made.get(`${f.id}/${name}`)!)));
          return b;
        },
        get sim() {
          return where.sim;
        },
        stage: where.stage,
      });
    });
    effect(() => {
      mix.volume(settings.volume.value);
      glide(mix.bus.radio.gain, settings.radioVolume.value ** 2, ctx.currentTime);
      glide(mix.bus.world.gain, clockStopped.value ? 0 : 1, ctx.currentTime, 0.12);
    });
    return mix;
  }

  frame(f: Frame): void {
    if (!this.#mix) return;
    const { camera } = this.#where.stage;
    this.#mix.listen(camera.position, this.#right.setFromMatrixColumn(camera.matrixWorld, 0));
    for (const p of this.#parts) p.frame?.(f);
  }

  event(e: GameEvent): void {
    for (const p of this.#parts) p.event?.(e);
  }

  reset(): void {
    for (const p of this.#parts) p.reset?.();
  }
}
