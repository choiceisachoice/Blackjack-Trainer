/** The typographic minus (U+2212), the one the app prints before a negative number. */
export const MINUS = '\u2212'

/**
 * A formatted number with the app's own minus.
 *
 * `Intl.NumberFormat` writes an ASCII hyphen in all seven languages. Beside
 * the tables, the count chips and the charts, which print U+2212, a loss of
 * "-$25" was shorter than the "+$25" above it and a line could break after
 * the sign. For what is shown only: a number that is stored, exported or
 * read back keeps the hyphen.
 *
 * @param text - A single formatted number, with or without a sign
 */
export function realMinus(text: string): string {
  return text.replace('-', MINUS)
}
