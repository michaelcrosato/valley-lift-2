import { defineControls } from '#input/feature.ts';
import { Radio } from './api.ts';

const BUTTONS = [
  ['first', 'confirm'],
  ['second', 'back'],
] as const;

/** Somebody asked you something. The first button is the first answer, the second the other. */
export default defineControls({
  id: 'radio',
  order: 15,
  create: () => ({
    frame({ sim, world, input }) {
      const { question } = world.state(Radio);
      if (!question) return;
      for (const [i, names] of BUTTONS.entries()) {
        // On a controller these are the same button, so use both up.
        const pressed = names.map((n) => input.take(n)).some(Boolean);
        const said = question.answers[i];
        if (pressed && said) sim.send('radio:answer', { answer: said.id });
      }
    },
  }),
});
