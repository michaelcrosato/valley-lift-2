import { defineControls } from '#input/feature.ts';
import { Dial, mayListen, tuned } from './api.ts';
import { Knob } from './ui/knob.ts';

/** How well something has to come in for the hand to slow down. */
const HEARD = 0.15;

export default defineControls({
  id: 'dial',
  // Before the one that lies down, and before the helicopter: while a hand is on the knob, back means off.
  order: 4,
  create() {
    const knob = new Knob();
    return {
      frame({ dt, sim, world, input }) {
        const d = world.state(Dial);
        if (!d.on) {
          knob.rest();
          if (mayListen(world) && input.take('tune')) sim.send('dial:open', {});
          return;
        }
        const enough = input.take('tune');
        if (input.take('back') || enough) {
          sim.send('dial:close', {});
          return;
        }
        // Whatever turns the helicopter turns the needle too.
        const { roll, yaw } = input.axes;
        const near = tuned(world);
        const by = knob.turn(
          Math.abs(yaw) > Math.abs(roll) ? yaw : roll,
          near && near.clear > HEARD ? near.off : undefined,
          dt,
        );
        if (by !== 0) sim.send('dial:tune', { to: d.at + by });
      },
      reset: () => knob.rest(),
    };
  },
});
