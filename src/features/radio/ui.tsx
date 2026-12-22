import { say } from '#text/text.ts';
import { defineUi } from '#ui/feature.ts';
import { SPEAKERS } from './api.ts';
import { air } from './ui/shared.ts';
import './ui.css';

/** What is said on the radio, written out. */
export default defineUi({
  id: 'radio',
  create(ctx) {
    const Line = () => {
      const line = air.now.value;
      if (!line) return null;
      const who = ctx.sim.world.define(SPEAKERS, line.who);
      return (
        <div class="radio-line" key={line.key} role="status">
          <div class="wave" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <header>
            <b>{say(who.name)}</b>
            {say(who.role)}
          </header>
          <p>{line.text}</p>
        </div>
      );
    };
    return {
      slots: { radio: Line },
      reset: () => air.clear(),
      frame: ({ dt }) => air.frame(dt),
      event(e) {
        if (e.type === 'radio:say') air.say(e.data);
      },
    };
  },
});
