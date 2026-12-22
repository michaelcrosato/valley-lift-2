import { hashString } from '#kernel/index.ts';
import { defineAudio } from '#audio/feature.ts';
import { channelHiss, murmur, squelch } from '#audio/voice.ts';
import { SPEAKERS } from './api.ts';
import { air } from './ui/shared.ts';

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

    const hush = (): void => {
      const v = voice;
      voice = undefined;
      if (!v) return;
      v.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      v.source.stop(ctx.currentTime + 0.1);
    };

    return {
      frame() {
        const line = air.now.value;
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
