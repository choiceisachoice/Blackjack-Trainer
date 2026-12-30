import type { HandOutcome } from './useGameLoop'
import type { InsuranceBet } from './InsuranceChip'

/** One line of the receipt: what it was, as a translation key, and what it paid. */
export interface ReceiptLine {
  id: 'main' | 'insurance' | 'net'
  labelKey: string
  amount: number
}

const MAIN_KEY: Record<HandOutcome, string> = {
  blackjack: 'casino.receipt.blackjack',
  win: 'casino.table.resultWin',
  loss: 'casino.table.resultLoss',
  push: 'casino.table.resultPush',
  surrender: 'casino.table.resultSurrenderFull',
}

/** Books are kept in cents; a sum of floats is brought back to them. */
const cents = (n: number) => Math.round(n * 100) / 100

/**
 * The round's money, taken apart — or null when there is nothing to take apart.
 *
 * With insurance taken, the figure under a seat is the sum of two bets: an
 * insured $25 blackjack reads "BJ! +$25", which is right and looks wrong to
 * anyone who knows that a blackjack pays $37.50 (outside review, 28 Dec 2026).
 * Without insurance the seat's figure already says everything.
 *
 * @param hands - How each hand ended, without the insurance
 * @param insurance - Each box's side bet, settled
 */
export function settlementReceipt(
  hands: readonly { result: HandOutcome; profit: number }[],
  insurance: readonly InsuranceBet[],
): ReceiptLine[] | null {
  if (hands.length === 0) return null
  const settled = insurance.filter(b => b.stake > 0 && b.outcome !== null)
  if (settled.length === 0) return null
  const main = cents(hands.reduce((sum, h) => sum + h.profit, 0))
  const side = cents(settled.reduce((sum, b) => sum + (b.outcome === 'win' ? b.stake * 2 : -b.stake), 0))
  return [
    // Several hands ended each in its own way: their sum has no one word.
    { id: 'main', labelKey: hands.length === 1 ? MAIN_KEY[hands[0].result] : 'casino.table.hands', amount: main },
    { id: 'insurance', labelKey: 'actions.insurance', amount: side },
    { id: 'net', labelKey: 'casino.receipt.net', amount: cents(main + side) },
  ]
}
