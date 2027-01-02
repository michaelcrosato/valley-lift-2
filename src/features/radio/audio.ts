import { hashString } from '#kernel/index.ts';
import { defineAudio } from '#audio/feature.ts';
import { channelHiss, murmur, squelch } from '#audio/voice.ts';
import { SHAKES, SPEAKERS } from './api.ts';
import { air } from './ui/shared.ts';

/** As often a second as a seat gives one a knock, how far the voice goes up and down with it, and how much of it goes missing. */
const KNOCKS = 10.4;
const WOBBLES = { pitch: 0.055, loud: 0.17 } as const;

/** Everybody on the channel, through an old headset. */
export default defineAudio({
  id: 'radio',
  sounds: {
    open: () => squelch(false, 3),
    close: () => squelch(true, 4),
    hiss: () => channelHiss(8),
  },
  create(of) {
    const { mix, sound } = of;
    const { ctx, bus } = mix;
    const channel = mix.loop(sound('hiss'), bus.radio);
    let key: number | undefined;
    let voice: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
    // Talk while something rattles, and your voice does too.
    const beat = ctx.createOscillator();
    beat.frequency.value = KNOCKS;
    const bends = ctx.createGain();
    const swells = ctx.createGain();
    bends.gain.value = swells.gain.value = 0;
    beat.connect(bends);
    beat.connect(swells);
    beat.start();
    const shake = (much: number): void => {
      bends.gain.setTargetAtTime(WOBBLES.pitch * much, ctx.currentTime, 0.06);
      swells.gain.setTargetAtTime(WOBBLES.loud * much, ctx.currentTime, 0.06);
    };

    const hush = (): void => {
      const v = voice;
      voice = undefined;
      if (!v) return;
      bends.disconnect();
      swells.disconnect();
      v.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      v.source.stop(ctx.currentTime + 0.1);
    };

    return {
      frame() {
        const line = air.now.value;
        if (line && voice) {
          const { world } = of.sim;
          let much = 0;
          for (const shaken of world.content(SHAKES).values()) much = Math.max(much, shaken(world, line.who));
          shake(Math.min(1, much));
        }
        if (line?.key === key) return;
        const was = key !== undefined;
        key = line?.key;
        hush();
        if (!line) {
          if (was) mix.shot(sound('close'), { bus: 'radio', gain: 0.3 });
          channel.set(0, 1, 0.02);
          mix.makeWay(false);
          return;
        }
        mix.shot(sound('open'), { bus: 'radio', gain: 0.34 });
        channel.set(0.05, 1, 0.02);
        mix.makeWay(true);
        const who = of.sim.world.define(SPEAKERS, line.who);
        const said = murmur(
          line.text,
          { pitch: 168 * who.pitch, pace: who.pace * 1.08, seed: hashString(line.text) | 1 },
          Math.max(1, air.left - 0.35),
        );
        const source = ctx.createBufferSource();
        source.buffer = mix.buffer([said]);
        const gain = ctx.createGain();
        gain.gain.value = 0.42;
        source.connect(gain).connect(bus.radio);
        bends.connect(source.playbackRate);
        swells.connect(gain.gain);
        source.start(ctx.currentTime + 0.12);
        source.onended = () => gain.disconnect();
        voice = { source, gain };
      },
      reset() {
        hush();
        key = undefined;
        channel.set(0, 1, 0.02);
        mix.makeWay(false);
      },
    };
  },
});
