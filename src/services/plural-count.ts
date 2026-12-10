/**
 * The number to hand i18next as `count`, so the plural form matches the number
 * the reader sees.
 *
 * i18next picks "1 deck" or "2 decks" from `count` with `Intl.PluralRules`,
 * which knows nothing of how the number was printed. Printed as "1,0", a
 * count of exactly 1 would still choose the singular — wrong in English and
 * German ("1.0 decks", "1,0 Decks"), where visible decimals take the plural.
 * A hair above the integer gives the rules the same answer the printed digits
 * would: plural in English and German, singular in French ("1,0 jeu"), as
 * each language writes it.
 *
 * @param n - The value, unrounded
 * @param maxDigits - The most fraction digits the display shows
 * @param minDigits - The fraction digits the display always shows (0: none)
 * @returns The count to pass to `t()`
 */
export function pluralCount(n: number, maxDigits: number, minDigits = 0): number {
  const factor = 10 ** maxDigits
  const shown = Math.round(Math.abs(n) * factor) / factor
  return minDigits > 0 && Number.isInteger(shown) ? shown + 0.001 : shown
}
