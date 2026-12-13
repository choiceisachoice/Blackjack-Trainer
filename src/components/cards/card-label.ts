import i18next from '../../i18n'

/**
 * A card's name for a screen reader, in the reader's language ("K de pique").
 *
 * Asks i18next directly instead of `useTranslation`: a casino table draws some
 * fifty memoised cards, and a language subscription in each of them buys only
 * this — a name that changes while the card is already on the felt.
 *
 * @param rank - Rank as the engine spells it
 * @param suit - Suit as the engine spells it
 */
export function cardLabel(rank: string, suit: string): string {
  return i18next.t(`cards.${suit}`, { rank })
}

/** The name of a card that lies face down. */
export function cardBackLabel(): string {
  return i18next.t('cards.faceDown')
}
