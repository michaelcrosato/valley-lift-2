import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'jobs.deed.delivered': [
    'Brought {count, plural, one {# crate} other {# crates}} to {place}',
    'What a faction remembers about you.',
  ],
  'jobs.deed.dropped': ['Took a job for {place} and gave it up', 'What a faction remembers about you.'],

  'jobs.offer': ['Job offer', 'Heading of the job slip.'],
  'jobs.for': ['For {client}', 'client is who pays: a faction.'],
  'jobs.pay': ['Pay'],
  'jobs.bonus': ['and {amount, number} more if nothing breaks', 'Follows the pay on the job slip.'],
  'jobs.take': ['Take it'],
  'jobs.later': ['Not now'],
  'jobs.waiting': ['Dagny has work for you'],
  'jobs.read': ['Read it'],
  'jobs.now': ['Job', 'Small label above the job in hand.'],
  'jobs.none': ['No job'],
  'jobs.drop': ['Give up this job', 'In the pause menu.'],
  'jobs.home': ['Fly home to {place}'],

  'jobs.slip': ['Paid', 'A rubber stamp on the pay slip. Keep it to one short word.'],
  'jobs.slip.total': ['Total'],
  'jobs.slip.thanks': ['{client} will remember this.', 'client is a faction.'],
  'jobs.slip.close': ['Good'],
  'jobs.away': ['{km} km', 'How far it is. km is already a number in your format.'],
  'jobs.away.near': ['{m, number} m'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
