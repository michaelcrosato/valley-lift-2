import { language, number, t, TEST_LANGUAGE } from '#text/text.ts';
import { settings } from './settings.ts';

/** Metres and metres a second in the units the player likes, rounded so the last digit does not flicker. */
export const speedIn = (mps: number): number =>
  Math.round(mps * (settings.units.value === 'metric' ? 3.6 : 1.9438));

/** Ones near the ground, where they matter, and tens further up. */
export const heightIn = (m: number): number => {
  const v = Math.max(0, settings.units.value === 'metric' ? m : m * 3.2808);
  const step = settings.units.value === 'metric' ? (v < 20 ? 1 : 5) : v < 50 ? 1 : v < 400 ? 5 : 10;
  return Math.round(v / step) * step;
};

/** Hours since midnight as a clock on a wall shows them, 0 to 24. */
export const timeOfDay = (hours: number): string =>
  new Intl.DateTimeFormat(language.value === TEST_LANGUAGE ? 'en' : language.value, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
    // To the second, or a third of an hour would come out as nineteen minutes.
  }).format(Math.round(hours * 3600) * 1000);

/** The day and the time on the player's own calendar. */
export const dayAndTime = (when: number): string =>
  new Intl.DateTimeFormat(language.value === TEST_LANGUAGE ? 'en' : language.value, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(when);

/** The way to somewhere is in kilometres for everyone. Pilots who want miles know the sum. */
export const distance = (m: number): string =>
  m < 950
    ? t('jobs.away.near', { m: Math.round(m / 10) * 10 })
    : t('jobs.away', { km: number(m / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) });
