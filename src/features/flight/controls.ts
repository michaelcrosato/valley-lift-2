import { smoothstep } from '#kernel/index.ts';
import { defineControls } from '#input/feature.ts';
import { settings } from '#ui/settings.ts';
import { Pilot, playerCraft } from './api.ts';

export default defineControls({
  id: 'flight',
  create() {
    let rattle = 0;
    return {
      frame({ sim, world, input, dt }) {
        const p = playerCraft(world);
        if (!p) return;
        const { roll, yaw, climb } = input.axes;
        // Forward keys always go forward. Only sticks can be upside down.
        const upside = settings.invertPitch.value && input.device !== 'keys';
        const pitch = upside ? -input.axes.pitch : input.axes.pitch;
        sim.send('flight:stick', { pitch, roll, yaw, climb });
        const assist = settings.assist.value;
        if (world.state(Pilot).assist !== assist) sim.send('flight:assist', { assist });
        const { engine, wrecked, read } = p.craft;
        if (input.take('engine') && !wrecked)
          sim.send('flight:engine', { on: engine === 'off' || engine === 'stopping' });

        // The airframe shaking comes through the hands, and so does every bump in the air. Short pulses, so it stops
        // soon after the shaking does.
        rattle -= dt;
        const shake = wrecked || engine === 'off' ? 0 : Math.max(0, read.shake - 0.12);
        const bump = Math.max(0, Math.hypot(read.bump, read.sway * 0.6) - 0.35) * 0.2;
        // Air that comes back up off the ground tickles, more and more over the last few metres.
        const low =
          read.landed || wrecked ? 0 : 0.13 * Math.min(1, read.blow) * smoothstep(5, 0.3, read.height);
        if (rattle <= 0 && shake + bump + low > 0.03) {
          input.rumble(Math.min(1, shake * 0.55 + bump), Math.min(1, shake * 0.3 + bump * 0.35 + low), 90);
          rattle = 0.08;
        }
      },
      event(e, input, world) {
        if (e.type === 'flight:touchdown' && playerCraft(world)?.entity === e.data.craft)
          input.rumble(Math.min(1, 0.15 + e.data.speed * 0.28), 0.25, 90 + Math.min(260, e.data.speed * 90));
        else if (e.type === 'flight:crash' && playerCraft(world)?.entity === e.data.craft)
          input.rumble(1, 1, 900);
        else if (e.type === 'flight:damage' && playerCraft(world)?.entity === e.data.craft)
          input.rumble(0.8, 0.9, 260);
      },
    };
  },
});
