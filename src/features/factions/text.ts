import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'factions.authority.name': ['Basin Authority'],
  'factions.authority.about': [
    'The old government. Still has the stamps, the trucks and the opinion that it is in charge.',
  ],
  'factions.front.name': ['Free Valley Front'],
  'factions.front.about': ['Rebels. Half of them farmers, all of them tired.'],
  'factions.corvane.name': ['Corvane Mining'],
  'factions.corvane.about': ['A company with its own guards. It does not take sides. It buys them.'],
  'factions.hands.name': ['Open Hands'],
  'factions.hands.about': ['Doctors and drivers who feed and patch up everyone. Never shoots first.'],
  'factions.saltmarsh.name': ['Saltmarsh Syndicate'],
  'factions.saltmarsh.about': ['Smugglers. Fair prices and short memories, unless you owe them.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
