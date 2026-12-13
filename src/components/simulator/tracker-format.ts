import { activeLocale } from '../../i18n'
import { MINUS, realMinus } from '../../utils/real-minus'

/**
 * A dollar amount in the reader's digits: the sign first, then the symbol.
 *
 * The log wrote the amount with `toFixed(2)` behind a dollar sign, which puts
 * a loss's minus after the symbol ("$-58.95") and an English decimal point on
 * every language's screen. Formatting only: the amount itself is never
 * rounded or changed in storage.
 *
 * @param n - The amount in dollars
 * @param options.signed - Prefix gains with "+"
 * @param options.digits - Decimal places, fixed (0 for whole dollars)
 */
export function trackerDollars(n: number, { signed = false, digits = 0 }: { signed?: boolean; digits?: number } = {}): string {
  const figure = Math.abs(n).toLocaleString(activeLocale(), { minimumFractionDigits: digits, maximumFractionDigits: digits })
  // A loss smaller than the last shown digit is not a loss on screen: no "-$0".
  const shownZero = Number(Math.abs(n).toFixed(digits)) === 0
  const sign = shownZero ? '' : n < 0 ? MINUS : signed ? '+' : ''
  return sign + '$' + figure
}

/**
 * A dollar amount in the reader's digits, signed when asked to.
 *
 * @param n - The amount in whole dollars
 * @param signed - Prefix gains with "+"
 */
export function introDollars(n: number, signed = false): string {
  return trackerDollars(n, { signed })
}

/**
 * A share (0–1) as a percentage in the reader's language: "60%" in English,
 * "60 %" in German, "%60" in Turkish.
 *
 * @param share - The value as a fraction of one
 * @param options.digits - Decimal places, fixed
 * @param options.signed - Prefix a gain with "+" (a return on the bankroll)
 */
export function trackerPercent(share: number, { digits = 0, signed = false }: { digits?: number; signed?: boolean } = {}): string {
  return realMinus(new Intl.NumberFormat(activeLocale(), {
    style: 'percent',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: signed ? 'exceptZero' : 'auto',
  }).format(share))
}

/**
 * Hours as a figure in the reader's digits, one decimal at most: "9.5",
 * "9,5", "19". The unit is added by the message (`sim.hoursShort`).
 *
 * @param hours - Hours played
 */
export function trackerHours(hours: number): string {
  return hours.toLocaleString(activeLocale(), { maximumFractionDigits: 1 })
}

/**
 * A bankroll axis tick: "$1.5K", "$12K", compact, in the reader's language.
 *
 * The logs printed thousands with `toFixed(0)` and a "k", which turns a
 * $1,000 to $2,000 axis into "$1k, $2k, $2k": two ticks with the same label.
 * Grouped always: German has no short form below a million, and without it
 * the tick read "$1500" beside a headline "$1.500".
 *
 * @param v - The tick value in dollars
 */
export function axisDollars(v: number): string {
  const figure = new Intl.NumberFormat(activeLocale(), { notation: 'compact', maximumFractionDigits: 1, useGrouping: true }).format(Math.abs(v))
  return (v < 0 ? MINUS : '') + '$' + figure
}
