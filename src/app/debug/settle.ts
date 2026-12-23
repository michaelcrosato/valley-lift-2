import type { Game } from '../game.ts';

/** Metres a picture of the clouds may be out of place before a tool has it drawn again. */
const FAR = 1500;

/**
 * For tools that ran ahead without drawing. Does what a player's computer would have done on the way: paints the ground
 * of the place nearby, which goes a stroke a frame, and draws the clouds as they look from here.
 */
export const settle = async (lift: Game, clouds = true): Promise<void> => {
  const { stage } = lift;
  stage.drawing = false;
  for (let k = 0; k < 60; k++) lift.frame(0);
  stage.drawing = true;
  if (!clouds) return;
  if (stage.sky.clouds.astray > FAR) stage.sky.clouds.renew();
  while (stage.sky.cloudStep(stage.renderer, 64) < 1) await new Promise((next) => setTimeout(next));
};
