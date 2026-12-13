import { useTranslation } from 'react-i18next'
import { Suit } from '../../engine/shoe/types'
import { CardBack } from '../cards/CardFace'
import type { Card } from '../../engine/shoe/types'
import { getHandValue, isSoft, isBust, isBlackjack } from '../../engine/rules/hand-utils'

/**
 * Static card figures for the Learn page.
 *
 * Separate from `components/cards/PlayingCard`, which is built for the table:
 * 3D flips, deal timing, slide-in from the shoe. A lesson wants the opposite —
 * a still, quiet illustration you can read while thinking.
 *
 * Every total shown here is computed by the engine (`getHandValue`, `isSoft`,
 * …) rather than typed in. A tutorial that teaches "A + 6 is a soft 17" must
 * not be able to drift from the code that decides what a soft 17 is.
 */

const SUIT_SYMBOL: Record<Suit, string> = {
  [Suit.Hearts]: '♥',
  [Suit.Diamonds]: '♦',
  [Suit.Clubs]: '♣',
  [Suit.Spades]: '♠',
}

/** The suit's name for a screen reader, as a message key. */
const SUIT_NAME_KEY: Record<Suit, string> = {
  [Suit.Hearts]: 'learn.hand.hearts',
  [Suit.Diamonds]: 'learn.hand.diamonds',
  [Suit.Clubs]: 'learn.hand.clubs',
  [Suit.Spades]: 'learn.hand.spades',
}

const isRed = (s: Suit) => s === Suit.Hearts || s === Suit.Diamonds

type CardSize = 'xs' | 'sm' | 'md'

/**
 * `xs` exists for the loading screen, where a card rides the head of the
 * progress bar and has to stand proud of a 22px slot without dwarfing it. It is
 * the smallest a card can be and still read as a card rather than as a white
 * block — below this the rank and the pip stop being separable.
 */
const SIZE: Record<CardSize, { box: string; rank: string; suit: string }> = {
  xs: { box: 'w-6 h-[34px] rounded-[3px]', rank: 'text-[0.62rem]', suit: 'text-[0.55rem]' },
  sm: { box: 'w-9 h-[52px] rounded-md', rank: 'text-[0.85rem]', suit: 'text-[0.75rem]' },
  md: { box: 'w-12 h-[68px] rounded-lg', rank: 'text-lg', suit: 'text-sm' },
}

/** One still playing card. */
export function TeachingCard({ card, size = 'md', faceDown = false }: {
  card: Card
  size?: CardSize
  faceDown?: boolean
}) {
  const s = SIZE[size]
  if (faceDown) {
    return (
      // The table's own card back. This used to be a blue striped box, so a
      // face-down card in a lesson was not the card the learner then met at
      // the table.
      <div aria-hidden className={`${s.box} shrink-0 overflow-hidden`}>
        <CardBack />
      </div>
    )
  }
  const red = isRed(card.suit)
  return (
    <div
      aria-hidden
      className={`${s.box} shrink-0 flex flex-col items-center justify-center leading-none select-none
        bg-[linear-gradient(160deg,#f4f2ec,#dcd9cf)] shadow-[0_6px_14px_-8px_rgba(0,0,0,.9)]`}
    >
      <span className={`${s.rank} font-bold ${red ? 'text-[#c41e3a]' : 'text-[#16181d]'}`}>
        {card.rank}
      </span>
      <span className={`${s.suit} ${red ? 'text-[#c41e3a]' : 'text-[#16181d]'}`}>
        {SUIT_SYMBOL[card.suit]}
      </span>
    </div>
  )
}

/**
 * A hand of cards with the total the engine computes for it.
 *
 * `label` names the situation ("You", "Dealer"); the total, the soft/hard
 * wording and the bust/blackjack call all come from the engine.
 */
export function HandFigure({ cards, label, size = 'md', hideSecond = false, note }: {
  cards: Card[]
  label?: string
  size?: CardSize
  /** Render the second card face down, the way a dealer's hole card sits. */
  hideSecond?: boolean
  note?: string
}) {
  const { t } = useTranslation()
  // What the figure shows, in words: every card is decoration to a screen
  // reader, which used to hear "You 19" and never which cards make it.
  const cardNames = cards
    .map((card, i) => (hideSecond && i === 1
      ? t('learn.hand.faceDown')
      : t('learn.hand.card', { rank: card.rank, suit: t(SUIT_NAME_KEY[card.suit]) })))
    .join(', ')
  const visible = hideSecond ? cards.slice(0, 1) : cards
  const { best } = getHandValue(visible)
  const soft = isSoft(visible)
  const bust = isBust(visible)
  const blackjack = !hideSecond && isBlackjack(cards)

  const total = blackjack
    ? 'Blackjack'
    : bust
      ? t('learn.hand.bust', { n: best })
      : soft
        ? t('learn.hand.soft', { n: best })
        : `${best}`

  return (
    <div className="flex flex-col gap-2">
      {label && (
        <span className="text-[0.6875rem] font-bold tracking-[0.16em] uppercase text-content/40">{label}</span>
      )}
      <div className="flex gap-1.5 items-end">
        <div role="img" aria-label={cardNames} className="flex gap-1.5 items-end" data-testid="hand-cards">
          {cards.map((card, i) => (
            <TeachingCard
              key={`${card.rank}${card.suit}${i}`}
              card={card}
              size={size}
              faceDown={hideSecond && i === 1}
            />
          ))}
        </div>
        <span className={`ml-2 text-sm font-semibold tabular-nums self-center ${
          bust ? 'text-error' : blackjack ? 'text-gold' : 'text-content/80'
        }`}>
          {total}
        </span>
      </div>
      {note && <p className="text-xs text-content/50 leading-snug max-w-[34ch]">{note}</p>}
    </div>
  )
}

