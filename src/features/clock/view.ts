import { heavensAt } from '#world/heavens.ts';
import { defineView } from '#view/feature.ts';
import { hourOf, rushing } from './api.ts';

/** Puts the sun and the moon where they belong. First of all the views, because the others are lit by them. */
export default defineView({
  id: 'clock',
  order: -10,
  create: ({ stage }) => ({
    frame({ world }) {
      stage.setHeavens(heavensAt(hourOf(world)));
      stage.hurry = rushing(world);
    },
  }),
});
