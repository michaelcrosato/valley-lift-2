import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'flight.speed': ['Speed'],
  'flight.height': ['Height', 'Above the ground.'],
  'flight.power': ['Power', 'How much of what the gearbox can carry is being used. 100% is the limit.'],
  'flight.fuel': ['Fuel'],
  'flight.condition': [
    'Condition',
    'How much of the helicopter is still in order. 100% is whole, at 0% it falls down. Only shown when it is damaged.',
  ],
  'flight.kt': ['kt', 'Knots.'],
  'flight.kmh': ['km/h'],
  'flight.ft': ['ft', 'Feet.'],
  'flight.m': ['m', 'Metres.'],
  'flight.percent': ['%'],
  'flight.minutes': ['{minutes, number} min', 'How long the fuel will last.'],
  'flight.north': ['N', 'North, on the compass.'],
  'flight.east': ['E'],
  'flight.south': ['S'],
  'flight.west': ['W'],
  'flight.warn.sink': ['Sinking. Nose forward.', 'Flashing warning.'],
  'flight.warn.power': ['Too much power', 'Flashing warning.'],
  'flight.warn.fuel': ['Low fuel', 'Flashing warning.'],
  'flight.warn.rotor': ['Rotor too slow', 'Flashing warning.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
