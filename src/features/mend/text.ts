import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'mend.ledger': ['Repairs', 'Why money went out: parts for mending the helicopter.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
