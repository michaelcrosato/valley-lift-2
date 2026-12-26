import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'outfit.ledger.fuel': ['Fuel', 'Why money went out.'],
  'outfit.ledger.job': ['Pay', 'Why money came in: a finished job.'],
  'outfit.ledger.recovery': ['Recovery crew', 'Why money went out: they dragged a wreck home.'],
  'outfit.money': ['{amount, number} cr', 'cr is short for credits, the money of the valley.'],
  'outfit.fuelling': ['Filling up'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
