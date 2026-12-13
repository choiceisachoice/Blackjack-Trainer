import i18next from '../i18n'

/** A span of time, split into the units it is shown in. */
export interface DurationParts {
  days?: number
  hours?: number
  minutes: number
}

/**
 * A short duration in the reader's language: "1d 7h 37m", "1 T 7 Std 37 Min".
 *
 * The letters were written in the code, so every language read "1d 7h 37m".
 * They are messages now (`units.*`), with a no-break space between number and
 * unit where the language puts one there. Leading zero units are left out;
 * a zero in the middle stays, so "1d 0h 5m" does not read as a shorter span.
 *
 * @param parts - The span
 */
export function durationText({ days = 0, hours = 0, minutes }: DurationParts): string {
  const out: string[] = []
  if (days > 0) out.push(i18next.t('units.day', { n: days }))
  if (days > 0 || hours > 0) out.push(i18next.t('units.hour', { n: hours }))
  out.push(i18next.t('units.minute', { n: minutes }))
  return out.join(' ')
}
