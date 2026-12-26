import { defineSim } from '#kernel/index.ts';
import { answer, Radio } from './api.ts';

/** Who is on the air is content other features add, and lines are events. All that runs here is the open question. */
export default defineSim({
  id: 'radio',
  states: [Radio],
  systems: [
    {
      id: 'radio.silence',
      phase: 'story',
      every: 0.1,
      run(world) {
        const { question } = world.state(Radio);
        if (question && world.time >= question.until) answer(world, null);
      },
    },
  ],
  commands: {
    'radio:answer'({ answer: given }, world) {
      if (world.state(Radio).question?.answers.some((a) => a.id === given)) answer(world, given);
    },
  },
});
