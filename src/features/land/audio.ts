import { defineAudio } from '#audio/feature.ts';

/** How far to look for a wall, in metres, and how finely. */
const FAR = 225;
const STEP = 15;

/** Rock close by on either side throws the sound of the blades back. You can hear a gorge before you see it end. */
export default defineAudio({
  id: 'land',
  create({ mix, stage }) {
    const { terrain } = stage.land;
    let wait = 0;
    return {
      frame({ dt }) {
        wait -= dt;
        if (wait > 0) return;
        wait = 0.12;
        const { ear } = mix;
        const m = stage.camera.matrixWorld.elements;
        const flat = Math.hypot(m[0], m[2]) || 1;
        const wall = (side: -1 | 1): number => {
          for (let d = STEP; d <= FAR; d += STEP)
            if (
              terrain.height(ear.x + (side * d * m[0]) / flat, ear.z + (side * d * m[2]) / flat) >
              ear.y + 6
            )
              return d;
          return Infinity;
        };
        mix.walls(wall(-1), wall(1));
      },
    };
  },
});
