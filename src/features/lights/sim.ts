import { defineSim, type World } from '#kernel/index.ts';
import { isDark } from '#features/clock/api.ts';
import { AIRFRAMES, Craft, playerCraft, type CraftData } from '#features/flight/api.ts';
import { Lights } from './api.ts';

const due = (world: World, c: CraftData): boolean =>
  isDark(world) && !c.wrecked && (c.engine === 'running' || (c.engine === 'starting' && c.since > 2.5));

/**
 * The landing light goes on when the engine runs in the dark, and off again when it does not. In between it stays as the
 * pilot wants it.
 */
export default defineSim({
  id: 'lights',
  requires: ['flight', 'clock'],
  components: [Lights],
  systems: [
    {
      id: 'lights.due',
      phase: 'react',
      every: 0.25,
      run(world) {
        for (const [craft, c] of world.query(Craft)) {
          if (!world.define(AIRFRAMES, c.airframe).lamp) continue;
          const l = world.get(craft, Lights) ?? world.add(craft, Lights, { on: false, due: false });
          const now = due(world, c);
          if (now === l.due) continue;
          l.due = now;
          if (l.on === now) continue;
          l.on = now;
          world.emit('lights:switched', { craft, on: now });
        }
      },
    },
  ],
  commands: {
    'lights:switch'(_, world) {
      const p = playerCraft(world);
      const l = p && world.get(p.entity, Lights);
      if (!l || p.craft.wrecked) return;
      l.on = !l.on;
      world.emit('lights:switched', { craft: p.entity, on: l.on });
    },
  },
});
