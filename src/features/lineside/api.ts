import { defineState, type World } from '#kernel/index.ts';
import type { Goal } from '#features/places/api.ts';

/**
 * What Emil is at on the far bank of Six Arch, once the wire hangs across the gap. First the iron arms on the bridge, on
 * foot. Then the poles, one after another: he pushes his cart there, puts a new pole up if the old one is broken, carries
 * the ladder over and leans it on, climbs up, joins the wire to the last, ties a strip of cloth to the pole, and takes it
 * all down again. In the evening he makes camp beside the road.
 */
export type Does =
  | 'thinks'
  | ('walks' | 'pulls' | 'ties')
  | ('comes' | 'rolls')
  | ('goes' | 'raises' | 'binds')
  | ('fetches' | 'takes' | 'brings' | 'leans' | 'slides')
  | ('climbs' | 'hauls' | 'twists' | 'steps' | 'marks' | 'descends')
  | ('lowers' | 'lifts' | 'returns' | 'stows')
  | ('unloads' | 'pitches' | 'lights' | 'opens' | 'settles')
  | ('rests' | 'beds' | 'sleeps' | 'folds' | 'packs' | 'loads');

/** Somewhere beside the valley road: metres out along it from the gap in the bridge, and metres to the right of its middle. */
export interface Beside {
  readonly s: number;
  readonly off: number;
}
export interface CartData {
  s: number;
  off: number;
  heading: number;
  /** Metres its wheels have gone. */
  rolled: number;
}
/** Where he spends a night. A helicopter can come down close by. */
export interface Camp {
  /** The middle of his lean-to. It is open ahead, towards the road. */
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly cart: Beside;
  readonly land: Pick<Goal, 'x' | 'z' | 'heading'>;
}

export type Hearth = Pick<Goal, 'x' | 'z' | 'heading'>;

export interface LinesideData {
  does: Does;
  /** When that began. */
  since: number;
  /** A helicopter or the rain keeps him from it. Then `since` goes along with the time. */
  held: boolean;
  /** Which wires hang on the bridge: from each iron arm to the next, and from the last of them to the first pole. */
  strung: boolean[];
  /** The number of the iron arm he is busy with, or of the pole. */
  arm: number | null;
  pole: number | null;
  /** The wire he has come for was on the ground. */
  down: boolean;
  /** Null until somebody has worked out where he found it. */
  cart: CartData | null;
  camp: Camp | null;
  /** The lean-to is up. */
  pitched: boolean;
  /** His stool stands open beside the fire. */
  stool: boolean;
  /** The ring of stones that he made his last fire in. It stays when he goes on. */
  hearth: Hearth | null;
  /** How many poles he has seen to. */
  poles: number;
  /** He has said that there is a helicopter in his way, or over him. */
  told: boolean;
}
export const Lineside = defineState<LinesideData>(
  'lineside',
  () => ({
    does: 'thinks',
    since: 0,
    held: false,
    strung: [false, false, false, false, false],
    arm: null,
    pole: null,
    down: false,
    cart: null,
    camp: null,
    pitched: false,
    stool: false,
    hearth: null,
    poles: 0,
    told: false,
  }),
  { version: 1 },
);

/** Condition: he has made camp beside the road for the night. */
export const camped = (world: World): boolean => world.state(Lineside).pitched;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** He has set out from the bridge. */
    'lineside:begun': { arms: number };
    /** He is done with a pole. So many he has seen to now, and so many are left. `new` if he had to put one up. */
    'lineside:pole': { pole: number; count: number; left: number; new: boolean };
    /** He did so many while the hours went by. */
    'lineside:went': { poles: number; left: number };
    /** He walks back to a wire that has come down again, so many metres. */
    'lineside:back': { pole: number; metres: number };
    /** His lean-to is up for the night, and the fire burns. */
    'lineside:camp': { left: number };
    /** Your rotor keeps him from his work: he holds on to a pole up there, or to his hat. */
    'lineside:blown': { up: boolean };
    /** You stand where he wants to go with his cart. */
    'lineside:waits': { pole: number | null };
  }
}
