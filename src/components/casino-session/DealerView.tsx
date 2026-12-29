import { useTranslation } from 'react-i18next'
import type { Card } from '../../engine/shoe/types'
import { useEffect, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { AnimatedTableCard, FlipCard } from './CardComponents'
import { handValueStr, DEALER_CARD } from './helpers'
import { HandBanner, type HandMoment } from './SeatView'
import { useLandedCount } from './useLandedCount'

/** Half the hole card's flip: from here on its face is what is seen. */
const FLIP_FACE_MS = 250

/** True once the hole card has turned far enough to show its face. */
function useFaceUp(revealed: boolean): boolean {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(revealed)
  if (!revealed && shown) setShown(false)
  useEffect(() => {
    if (!revealed) return
    const id = setTimeout(() => setShown(true), FLIP_FACE_MS)
    return () => clearTimeout(id)
  }, [revealed])
  return revealed && (shown || !!reduced)
}

interface DealerViewProps {
  dealerCards: Card[]
  dealerHoleRevealed: boolean
  /**
   * What the empty dealer's place says before the deal; "Place your bet to
   * deal" when omitted, nothing when null (a table without a bet to place).
   */
  emptyLabel?: string | null
  /**
   * The room for the hand, in table units, from its first card's left edge
   * to the shoe (`dealerRoom`). A long hand closes up to stay inside it;
   * unlimited when omitted.
   */
  room?: number
}

/** From this many cards on the hand may close up: the first three always fit. */
const TIGHTEN_FROM = 4

/**
 * How far each dealer card lies from the one before it.
 *
 * @param count - Cards in the hand
 * @param room - The room the hand has (see `DealerViewProps.room`)
 */
function cardStep(count: number, room: number): number {
  if (count < TIGHTEN_FROM) return DEALER_CARD.step
  return Math.min(DEALER_CARD.step, Math.max(0, (room - DEALER_CARD.width) / (count - 1)))
}

/**
 * The dealer's area: label, cards (equal size, hole card face-down until
 * revealed) and running total. The shoe and discard tray live in the table's
 * top rail, not here; from four cards on the hand closes up where it would
 * otherwise reach the shoe (an upright table).
 *
 * The total is read from the cards that have landed, like a seat's (see
 * `useLandedCount`). A bust and a blackjack are said on the cards, as they are
 * for every player: the dealer's 22 used to be a number and nothing else, on
 * the one hand that decides the whole table. The plate lies over the cards and
 * takes no room, so the dealer's box is the size it always was.
 */
export function DealerView({ dealerCards, dealerHoleRevealed, emptyLabel, room = Infinity }: DealerViewProps) {
  const { t } = useTranslation()
  const placeholder = emptyLabel === undefined ? t('casino.table.placeBetToDeal') : emptyLabel
  const landed = useLandedCount(dealerCards.length)
  const faceUp = useFaceUp(dealerHoleRevealed)
  // Both cards count once the hole card shows its face, not from the moment it
  // starts to turn: the number stood under a card still lying on its back.
  const down = dealerCards.slice(0, faceUp ? Math.max(2, landed) : Math.min(1, landed))
  const total = handValueStr(down)
  const moment: HandMoment | null = !faceUp ? null
    : Number(total) > 21 ? 'bust'
    : dealerCards.length === 2 && total === '21' ? 'blackjack'
    : null
  const step = cardStep(dealerCards.length, room)
  const fan = DEALER_CARD.width + step * Math.max(0, dealerCards.length - 1)
  return (
    <div className="relative flex flex-col items-center gap-1">
      <span className="text-sm text-white/50 uppercase tracking-widest font-semibold">{t('casino.table.dealer')}</span>
      {/* One box for the whole session: the room for the cards and the total is
          there before the first card, and a card is placed at a fixed step from
          the first, so a dealer who draws moves nothing that is already down —
          except the long hand that has to close up before the shoe.
          The hand used to be a centred row that re-centred on every draw. */}
      <div className="flex flex-col items-center mt-1">
        <div className="relative" style={{ width: DEALER_CARD.width + DEALER_CARD.step, height: DEALER_CARD.height }}>
          {dealerCards.length === 0 && placeholder && (
            <span className="absolute inset-0 grid place-items-center text-center text-white/25 text-sm italic whitespace-nowrap">{placeholder}</span>
          )}
          {dealerCards.map((c, i) => (
            <div key={`dealer-${i}`} className="absolute top-0 motion-safe:transition-[left] duration-300 ease-out" style={{ zIndex: i, left: i * step }} data-testid="dealer-card-place">
              {i === 1 ? (
                <FlipCard card={c} revealed={dealerHoleRevealed} size="dealer" />
              ) : (
                <AnimatedTableCard card={c} animateIn delay={0} size="dealer" />
              )}
            </div>
          ))}
          {moment && <HandBanner key={moment} moment={moment} left={fan / 2} />}
        </div>
        <span className={`text-base text-white/85 font-bold mt-1 ${down.length === 0 ? 'invisible' : ''}`} data-testid="dealer-total">
          {down.length === 0 ? '0' : total}
        </span>
      </div>
    </div>
  )
}
