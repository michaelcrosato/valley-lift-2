import { clamp01, hashString } from '#kernel/index.ts';
import { defineAudio } from '#audio/feature.ts';
import { glide, type Loop } from '#audio/mixer.ts';
import { murmur } from '#audio/voice.ts';
import { talking } from '#ui/aside.ts';
import { Dial, STATIONS, tuned, VOICES, type Fill } from './api.ts';
import { fills, noise, whistle, WHISTLE } from './audio/fills.ts';
import { spoken } from './ui/shared.ts';

/** How loud what a station sends is by itself, and behind somebody who talks. */
const LOUD: Readonly<Record<Fill, readonly [alone: number, behind: number]>> = {
  notes: [0.3, 0],
  stove: [0.5, 0.2],
  ticks: [0.34, 0.12],
  band: [0.4, 0.1],
  bell: [0.45, 0.14],
  hum: [0.3, 0.16],
};
const VOICE = 0.4;
/** What is left of it while somebody talks to you, seconds it takes, and the same for switching it on. */
const LOW = 0.22;
const EASE = 0.12;

interface Playing {
  readonly set: GainNode;
  readonly station: GainNode;
  readonly sky: Loop;
  readonly near: Loop;
  readonly fills: Map<Fill, Loop>;
}

/** The set itself: the sky between the stations, the whistle beside them, and whoever is there. */
export default defineAudio({
  id: 'dial',
  sounds: { ...fills, noise, whistle },
  create(of) {
    const { mix, sound } = of;
    const { ctx, bus } = mix;
    let on: Playing | undefined;
    let voice: { key: string; source: AudioBufferSourceNode; gain: GainNode } | undefined;

    const open = (): Playing => {
      const set = ctx.createGain();
      set.gain.value = 0;
      // A loudspeaker the size of a saucer, in a wooden box.
      const box = ctx.createBiquadFilter();
      box.type = 'bandpass';
      box.frequency.value = 850;
      box.Q.value = 0.45;
      box.connect(set).connect(bus.radio);
      const station = ctx.createGain();
      station.gain.value = 0;
      station.connect(box);
      return {
        set,
        station,
        fills: new Map<Fill, Loop>(),
        sky: mix.loop(sound('noise'), box, undefined, Math.random() * 3),
        near: mix.loop(sound('whistle'), box),
      };
    };
    const hush = (): void => {
      if (!voice) return;
      const { source, gain } = voice;
      voice = undefined;
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      source.stop(ctx.currentTime + 0.15);
    };
    const close = (): void => {
      hush();
      if (!on) return;
      const { set, sky, near, fills: loops } = on;
      on = undefined;
      for (const l of [sky, near, ...loops.values()]) l.stop();
      set.disconnect();
    };

    return {
      frame({ dt, world }) {
        const d = world.state(Dial);
        if (!d.on) {
          close();
          return;
        }
        const now = ctx.currentTime;
        on ??= open();
        const { set, station, sky, near, fills: loops } = on;
        glide(set.gain, dt === 0 ? 0 : talking.value ? LOW : 1, now, EASE);

        const t = tuned(world);
        const clear = t?.clear ?? 0;
        const off = Math.abs(t?.off ?? 99);
        glide(station.gain, clear, now, 0.04);
        sky.set(0.5 * (1 - 0.86 * clear), 1, 0.04);
        // It comes down as the needle gets there, and is gone when it has. High up it is hardly there.
        const beside = clamp01((off - 0.7) / 1.5) * clamp01(1.4 - off / 8);
        near.set(t ? 0.05 * beside : 0, (160 + 300 * Math.min(off, 9)) / WHISTLE, 0.03);

        const sends = t && world.define(STATIONS, t.id).fill;
        const line = spoken.value;
        if (sends && !loops.has(sends)) loops.set(sends, mix.loop(sound(sends), station));
        for (const [fill, loop] of loops)
          loop.set(fill === sends ? LOUD[fill][d.sent ? 1 : 0] : 0, 1, fill === sends ? 0.3 : 0.05);

        if (line?.key === voice?.key) return;
        hush();
        if (!line) return;
        const { pitch, pace } = VOICES[line.who]!;
        const said = murmur(
          line.text,
          { pitch: 168 * pitch, pace: pace * 1.05, seed: hashString(line.text) | 1 },
          Math.max(1, line.seconds),
        );
        const source = ctx.createBufferSource();
        source.buffer = mix.buffer([said]);
        const gain = ctx.createGain();
        gain.gain.value = VOICE;
        source.connect(gain).connect(station);
        source.start(now, Math.min(line.gone, said.length / ctx.sampleRate));
        source.onended = () => gain.disconnect();
        voice = { key: line.key, source, gain };
      },
      reset: close,
    };
  },
});
