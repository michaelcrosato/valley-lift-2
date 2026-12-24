import { lerp, type World } from '#kernel/index.ts';
import { toSite } from '#world/site.ts';
import { isDark } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { unlit } from '#features/lights/api.ts';
import { playerAt } from '#features/places/api.ts';
import { sightBetween } from '#features/weather/api.ts';
import { Guard } from './api.ts';
import { BRIDGE, POST } from './bridge.ts';

/** Metres from the guard at which you begin to come by, and at which you are gone. */
const COMES = 480;
const GONE = 560;
/** How far off she tells what you are: by a light, by your shape against the sky, and when you are below the road. */
const LIT = 420;
const SHAPE = 72;
const BELOW = 24;
/** You are through this far behind the bridge. */
const THROUGH = 40;
/** Height of her eyes above what she stands on. */
const EYES = 1.6;

type Spot = Readonly<{ x: number; y: number; z: number }>;

/** Whether there is no hill between the guard and a spot in the air. */
const clear = (world: World, to: Spot): boolean => {
  const ground = world.use(Ground);
  for (let t = 0.1; t < 0.95; t += 0.1) {
    const y = lerp(POST.y + EYES, to.y, t);
    if (ground.height(lerp(POST.x, to.x, t), lerp(POST.z, to.z, t)) > y) return false;
  }
  return true;
};

/** Ylva sees whatever has a light on it from far away. Without one you are a noise, unless you come right up to her. */
export const watch = (world: World): void => {
  const s = world.state(Guard);
  const you = playerAt(world);
  const away = you ? Math.hypot(you.x - POST.x, you.z - POST.z) : Infinity;
  if (!you || you.craft.wrecked || away > GONE) {
    s.passing = null;
    return;
  }
  const along = toSite(BRIDGE, you.x, you.z).x;
  if (!s.passing) {
    if (away > COMES) return;
    s.passing = { from: Math.sign(along) || 1, seen: false, past: false };
  }
  const p = s.passing;
  const { entity: craft } = you;
  const far = Math.hypot(away, you.y - POST.y);
  const under = you.y < BRIDGE.deck;
  // In fog and rain she sees no further than anybody else, and a shape is lost long before a light is.
  const sight = sightBetween(world, { ...POST, y: POST.y + EYES }, you);
  const most = unlit(world, craft) ? Math.min(under ? BELOW : SHAPE, 0.35 * sight) : Math.min(LIT, sight);
  if (!p.seen && far < most && clear(world, you)) {
    p.seen = true;
    world.emit('narrows:seen', { craft, dark: isDark(world) });
  }
  if (!p.past && along * p.from < -THROUGH) {
    p.past = true;
    if (!p.seen) world.emit('narrows:slipped', { craft, under });
  }
};
