import { say as words, t } from '#text/text.ts';
import type { Call } from '../api.ts';

/** What he calls out, as it is written. */
export const written = ({ say, n = 0, way = 'behind' }: Call): string => words(say, { n, way });
/** And as it sounds: nobody can pronounce a figure. */
export const spoken = (call: Call): string =>
  call.n === undefined ? written(call) : written(call).replace(/\p{Nd}+/u, t('crew.number', { n: call.n }));
