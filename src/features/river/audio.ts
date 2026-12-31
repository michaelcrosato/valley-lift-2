import { smoothstep } from '#kernel/index.ts';
import { RIVER_LINE } from '#world/river.ts';
import { filter, level, mix as add, whiteNoise } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { bubbles } from '#audio/water.ts';

/** The river, from wherever it is nearest. */
export default defineAudio({
  id: 'river',
  sounds: {
    stream: () => {
      const x = level(bubbles(5, 260, 380, 1900, 3), 0.1);
      add(x, level(filter(whiteNoise(5, 4), 'band', 620, 0.5), 0.06));
      return level(x, 0.14);
    },
    rapids: () => {
      const x = level(filter(filter(whiteNoise(4.5, 14), 'low', 1500, 0.5), 'high', 160), 0.12);
      add(x, level(filter(whiteNoise(4.5, 15), 'band', 2600, 0.5), 0.035));
      add(x, level(bubbles(4.5, 120, 240, 900, 16), 0.05));
      return level(x, 0.17);
    },
  },
  create({ mix, sound }) {
    const spot = mix.spot(20, 480);
    const stream = mix.loop(sound('stream'), spot.in);
    const rapids = mix.loop(sound('rapids'), spot.in);
    let wait = 0;
    let steep = 0;
    return {
      frame({ dt }) {
        wait -= dt;
        if (wait > 0) return;
        wait = 0.2;
        const { ear } = mix;
        let best = 0;
        let d2 = Infinity;
        for (let i = 0; i < RIVER_LINE.length; i++) {
          const p = RIVER_LINE[i]!;
          const q = (p.x - ear.x) ** 2 + (p.z - ear.z) ** 2;
          if (q < d2) {
            d2 = q;
            best = i;
          }
        }
        const p = RIVER_LINE[best]!;
        const a = RIVER_LINE[Math.max(0, best - 3)]!;
        const b = RIVER_LINE[Math.min(RIVER_LINE.length - 1, best + 3)]!;
        steep = Math.abs(a.level - b.level) / Math.max(1, Math.hypot(a.x - b.x, a.z - b.z));
        spot.place(p.x, p.level, p.z);
        const white = smoothstep(0.003, 0.014, steep);
        stream.set(0.5 * (1 - 0.6 * white), 1, 0.4);
        rapids.set(0.12 + 0.75 * white, 0.9 + 0.15 * white, 0.4);
      },
    };
  },
});
