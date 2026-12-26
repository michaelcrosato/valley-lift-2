/**
 * Every line a player can read has an id, the English, and a note for whoever translates it.
 *
 * A feature keeps its own in text.ts and adds them to the list of known ids, so `t('no.such.line')` does not compile:
 *
 *   const text = defineText({
 *     'cargo.flour': ['Flour', 'Sacks of it. On the job card and the pay slip.'],
 *   });
 *   export default text;
 *   declare module '#text/messages.ts' {
 *     interface Messages extends TextOf<typeof text> {}
 *   }
 *
 * Lines are in ICU message format: {name}, {count, plural, one {# crate} other {# crates}}. Never build a sentence out
 * of pieces in code, because other languages order them differently.
 */

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Messages {}
export type MessageId = keyof Messages;

export type Line = readonly [english: string, note?: string];
export type TextTable = Readonly<Record<string, Line>>;
export type TextOf<T> = { readonly [K in keyof T]: string };

export const defineText = <const T extends TextTable>(table: T): T => table;
