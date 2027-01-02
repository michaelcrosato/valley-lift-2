import { lerp, smoothstep, type World } from '#kernel/index.ts';
import { pinAt, type Line } from '#world/line.ts';
import { ARMS } from '#features/narrows/api.ts';
import { Telegraph, type Strand } from '#features/telegraph/api.ts';
import { Lineside, type LinesideData } from './api.ts';
import { shareOf } from './steps.ts';
import { FIRST, firstPin } from './stops.ts';

/** The iron arms he has to climb nothing for. The one at the gap has its wire already. */
export const LAST_ARM = ARMS.far.length - 1;

/** How far a wire hangs through between two of them, and how far while it lies on the parapet. */
const SAG = 0.1;
const LIES = 0.62;

const known = new WeakMap<Line, readonly Strand[]>();
const all = (world: World): readonly Strand[] => {
  const { line } = world.use(Telegraph);
  let strands = known.get(line);
  if (!strands) {
    const ends = [...ARMS.far.map((a) => a.at), pinAt(line.poles[FIRST]!, firstPin(world))];
    strands = ends
      .slice(1)
      .map((to, i) => ({ id: `six-arch arm ${i}`, from: ends[i]!, to, sag: i < LAST_ARM ? SAG : SAG / 2 }));
    known.set(line, strands);
  }
  return strands;
};

/** Which of them he is just pulling tight. */
const pulling = ({ does, arm, pole }: LinesideData): number =>
  does === 'pulls' && arm !== null ? arm - 1 : does === 'hauls' && pole === FIRST ? LAST_ARM : -1;

/** The wires on the bridge, from its gap to the first pole. */
export const onBridge = (world: World): readonly Strand[] => {
  const s = world.state(Lineside);
  const tight = pulling(s);
  return all(world).flatMap((w, i) => {
    if (s.strung[i]) return [w];
    if (i !== tight) return [];
    return [{ ...w, sag: lerp(LIES, w.sag, smoothstep(0.15, 0.9, shareOf(world, s))) }];
  });
};

/** Somebody has flown into one of them. */
export const cutOnBridge = (world: World, id: string): void => {
  const i = all(world).findIndex((w) => w.id === id);
  if (i >= 0) world.state(Lineside).strung[i] = false;
};
