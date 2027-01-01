import { hashString } from '#kernel/index.ts';
import { defineAudio } from '#audio/feature.ts';
import { murmur } from '#audio/voice.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import { talking } from '#ui/aside.ts';
import { HE } from './api.ts';
import { spoken } from './ui/words.ts';

/** How loud he is, and how loud while somebody else talks: one has to hear both. */
const LOUD = { alone: 0.44, over: 0.3 } as const;
/** Seconds that the longest of them may take. */
const MOST = 1.15;

/**
 * Over the intercom, quicker than he talks otherwise, and a little higher, because he shouts against the wind. The same
 * call always sounds the same: after a few landings you know his `three` from his `two` without looking.
 */
export default defineAudio({
  id: 'crew',
  create(of) {
    const { mix } = of;
    const made = new Map<string, AudioBuffer>();
    return {
      event(e) {
        if (e.type !== 'crew:call') return;
        const text = `${spoken(e.data)}.`;
        let sound = made.get(text);
        if (!sound) {
          const { pitch, pace } = of.sim.world.define(SPEAKERS, HE);
          const voice = { pitch: 186 * pitch, pace: 1.24 * pace, seed: hashString(text) | 1 };
          sound = mix.buffer([murmur(text, voice, MOST)]);
          made.set(text, sound);
        }
        mix.shot(sound, { bus: 'radio', gain: talking.value ? LOUD.over : LOUD.alone });
      },
    };
  },
});
