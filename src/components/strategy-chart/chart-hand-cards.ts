/** One card to draw: its rank and suit as the card drawing spells them. */
export interface ChartCard {
  rank: string
  suit: 'Hearts' | 'Diamonds' | 'Clubs' | 'Spades'
}

/** Two cards that make each hard total without an ace or a pair. */
const HARD: Record<string, [string, string]> = {
  '17': ['10', '7'], '16': ['10', '6'], '15': ['10', '5'], '14': ['10', '4'], '13': ['10', '3'], '12': ['10', '2'],
  '11': ['6', '5'], '10': ['6', '4'], '9': ['5', '4'], '5-8': ['5', '3'],
}

/**
 * An example of the hand a chart row stands for, as two cards.
 *
 * @param label - The row's label: "16", "5-8", "A,7", "8,8"
 */
export function chartHandCards(label: string): [ChartCard, ChartCard] {
  const [a, b] = label.includes(',') ? label.split(',') : HARD[label] ?? ['10', '6']
  return [{ rank: a, suit: 'Spades' }, { rank: b, suit: 'Hearts' }]
}
