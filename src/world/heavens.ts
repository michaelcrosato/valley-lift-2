import { smoothstep } from '#kernel/index.ts';

/** A direction in the sky: the compass heading it lies at, and how high above the horizon, both in radians. */
export interface Aim {
  heading: number;
  elevation: number;
}

/** The hour at which the game begins: the light the valley was painted for. */
export const MORNING = 8.687;

const DEGREE = Math.PI / 180;
/** Far enough north that the sun stays low all day and dusk is long. */
const LATITUDE = 57 * DEGREE;
/** The valley's north is a little off, so that the first morning is lit from where it looks best. */
const TURN = -0.169;
/** How far north of the equator the full moon stands in autumn, and when it is highest. */
const MOON_NORTH = 14 * DEGREE;
const MOON_HIGH = 23.7;
/** How many degrees below the horizon the sun is when it no longer reaches even the highest clouds. */
const GONE = 3.4;

const aim = (hour: number, high: number, north: number): Aim => {
  const turn = (hour - high) * 15 * DEGREE;
  const east = -Math.cos(north) * Math.sin(turn);
  const level = Math.cos(north) * Math.cos(turn);
  const up = Math.sin(LATITUDE) * Math.sin(north) + Math.cos(LATITUDE) * level;
  const ahead = Math.cos(LATITUDE) * Math.sin(north) - Math.sin(LATITUDE) * level;
  const heading = Math.atan2(east, ahead) + TURN;
  return { heading: (heading + 2 * Math.PI) % (2 * Math.PI), elevation: Math.asin(up) };
};

/** Hours count from midnight. Day and night are equally long: up at six, down at eighteen. */
export const sunAt = (hour: number): Aim => aim(hour, 12, 0);
export const moonAt = (hour: number): Aim => aim(hour, MOON_HIGH, MOON_NORTH);

/** What stands in the sky at an hour. */
export interface Heavens {
  readonly sun: Aim;
  readonly moon: Aim;
  /**
   * Which of the two throws shadows. They change places while neither does: the sun is too far down by then, and the
   * moon is not let in yet.
   */
  readonly by: 'sun' | 'moon';
  /** How much of the moon's light counts, 0 to 1. In real life nobody sees it before the dusk is nearly over either. */
  readonly moonlight: number;
  /** 0 by day, 1 in the middle of the night. */
  readonly night: number;
  /** How far the stars have gone round their pole, in radians, and where that pole is. */
  readonly turn: number;
  readonly pole: Aim;
}

export const heavensAt = (hour: number): Heavens => {
  const sun = sunAt(hour);
  const down = -sun.elevation / DEGREE;
  return {
    sun,
    moon: moonAt(hour),
    by: down < GONE ? 'sun' : 'moon',
    moonlight: smoothstep(GONE + 0.2, 8.5, down),
    night: smoothstep(1, 9, down),
    turn: hour * 15 * DEGREE,
    pole: { heading: TURN, elevation: LATITUDE },
  };
};
