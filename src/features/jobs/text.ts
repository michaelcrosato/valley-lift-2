import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'jobs.deed.delivered': ['Did what they said they would, for {place}', 'What people remember about you.'],
  'jobs.deed.dropped': ['Took a job for {place} and gave it up', 'What people remember about you.'],

  'jobs.for': ['For {client}', 'client is who asks: a person, a town or a faction.'],
  'jobs.pay': ['Pay'],
  'jobs.unpaid': ['No pay this time', 'On the job slip, where the pay stands otherwise.'],
  'jobs.bonus': ['and {amount, number} more if nothing breaks', 'Follows the pay on the job slip.'],
  'jobs.take': ['Take it'],
  'jobs.later': ['Not now'],
  'jobs.waiting': ['Dagny has work for you'],
  'jobs.read': ['Read it'],
  'jobs.drop': ['Give up this job', 'In the pause menu.'],
  'jobs.home': ['Fly home to {place}'],

  'jobs.slip': ['Paid', 'A rubber stamp on the pay slip. Keep it to one short word.'],
  'jobs.slip.total': ['Total'],
  'jobs.slip.thanks': ['{client} will remember this.', 'client is a town or a faction.'],
  'jobs.slip.close': ['Good'],
  'jobs.away': ['{km} km', 'How far it is. km is already a number in your format.'],
  'jobs.away.near': ['{m, number} m'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
