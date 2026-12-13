import { useTranslation } from 'react-i18next'
import type { HandOutcome } from './useGameLoop'

/**
 * The player's own result, as a key rather than a sentence.
 *
 * `casino.table.result*` is the same set the split hands and the bots already
 * use, so a table shows one vocabulary rather than two.
 */
const SETTLEMENT_KEY: Record<HandOutcome, string> = {
  blackjack: 'casino.table.resultBlackjack',
  win: 'casino.table.resultWin',
  loss: 'casino.table.resultLoss',
  push: 'casino.table.resultPush',
  surrender: 'casino.table.resultSurrender',
}
import { motion, useReducedMotion } from 'framer-motion'
import type { Card } from '../../engine/shoe/types'
import type { BotPlayer, BotRoundResult, BotTurnHandView } from '../../engine/casino-session/types'
import { AnimatedTableCard, BotStatusBadge, DealScaled } from './CardComponents'
import { ChipStack, type ChipOutcome } from './Chip'
import { InsuranceChip, type InsuranceBet } from './InsuranceChip'
import { formatDollar, handValueStr, isSettledStep, TABLE_CARD } from './helpers'
import type { BotStatus, GameStep } from './helpers'
import { useLandedCount } from './useLandedCount'

/** How one hand ended and what it paid. */
export interface HandSettlement {
  result: HandOutcome
  profit: number
}

/**
 * The word in front of the player's figure.
 *
 * Three results are not what their name says once the insurance is in the
 * figure: a hand lost to a dealer blackjack and made whole by its insurance is
 * not a "loss of $0", it was insured; a blackjack that pushed against the
 * dealer's and was paid by its insurance is not a "push +$25", it took even
 * money. And a surrender is spelled out where the line has the room.
 *
 * @param settlement - The box's result and figure
 * @param fullWords - The seat is wide enough for a whole word
 */
function settlementKey(settlement: HandSettlement, fullWords: boolean): string {
  if (settlement.result === 'loss' && settlement.profit === 0) return 'casino.table.resultInsured'
  if (settlement.result === 'push' && settlement.profit > 0) return 'casino.table.resultEvenMoney'
  if (settlement.result === 'surrender' && fullWords) return 'casino.table.resultSurrenderFull'
  return SETTLEMENT_KEY[settlement.result]
}

/** The largest a label is drawn back up inside a row of hands that was scaled down. */
const LABEL_BOOST_MAX = 1.6

/** How far a label is drawn back up in a group scaled to `scale`: to its own size, within reason. */
function labelBoost(scale: number): number {
  return scale < 1 ? Math.min(LABEL_BOOST_MAX, 1 / scale) : 1
}

/** A label's zoom: the row's own (`--label-zoom`, set by the table), times the hand's. */
function labelZoom(boost: number): string {
  return boost > 1 ? `calc(var(--label-zoom, 1) * ${boost.toFixed(3)})` : 'var(--label-zoom, 1)'
}

const CARD_W = TABLE_CARD.width
const CARD_STEP = TABLE_CARD.step
/** Two cards side by side: what a seat is centred on. */
const HAND_BASE = CARD_W + CARD_STEP
const SPLIT_GAP = 10

/**
 * One fanned hand of cards + its total.
 *
 * **Nothing already on the table moves when a card arrives.** The hand used to
 * be a centred flex row, so every hit re-centred it: the cards the player was
 * reading slid left by half a card, and the seat grew with them. Cards are now
 * placed from the left edge of a box that never changes size — `width` — and a
 * new card lands to the right of the last one.
 *
 * `reach` is how far to the right the fan may extend (a single hand may run
 * over its box into the free part of its seat). Only a hand too long for its
 * reach tightens its step, and a box narrower than one card scales the hand.
 *
 * **The total waits for the card.** It is worked out from the cards that have
 * landed (`useLandedCount`), not from the ones dealt: the number used to be on
 * the felt 0.6 s before the card that made it, and a bust was announced over a
 * hand that did not show it yet.
 */
function Hand({ cards, animateFrom = 0, totalClass = 'text-sm', width = HAND_BASE, reach = width, moment = null, boost = 1 }: {
  cards: Card[]; animateFrom?: number; totalClass?: string
  /** A blackjack or a win, from the seat; a bust the hand sees for itself. */
  moment?: HandMoment | null
  /** Width of the box the hand is laid out in. */
  width?: number
  /** How far from the box's left edge the last card may end. */
  reach?: number
  /** How far the total is drawn back up when the hand stands in a scaled-down group. */
  boost?: number
}) {
  const scale = Math.min(1, width / (CARD_W + 10))
  const room = Math.max(CARD_W, reach / scale)
  const step = cards.length > 1 ? Math.min(CARD_STEP, (room - CARD_W) / (cards.length - 1)) : CARD_STEP
  // What is on the felt: a card in the air is not part of the total yet.
  const landed = useLandedCount(cards.length)
  const down = landed < cards.length ? cards.slice(0, landed) : cards
  // A bust is on the table the moment the card that causes it is: no seat has
  // to tell the hand. It outranks anything the seat says.
  const bust = down.length > 2 && Number(handValueStr(down)) > 21
  // A blackjack is one when its second card is down, not while it flies.
  const shown: HandMoment | null = bust ? 'bust' : landed >= cards.length ? moment : null
  const fan = CARD_W + step * Math.max(0, cards.length - 1)
  return (
    <div
      className="flex flex-col items-center gap-0.5"
      style={{ width }}
      {...(cards.length === 0 ? { 'aria-hidden': true, 'data-testid': 'hand-placeholder' } : {})}
    >
      {/* The room is there before the first card: the seat row is bottom-aligned,
          and a hand that appeared with its first card pushed its chip up by a
          card's height in one frame. */}
      <div className="relative self-start" style={{ height: TABLE_CARD.height, width: width / scale, transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: 'top left' }}>
        {cards.map((c, ci) => (
          <div
            key={ci}
            className="absolute top-0 transition-[filter] duration-500"
            style={{ zIndex: ci, left: ci * step, filter: bust ? 'grayscale(0.7) brightness(0.62)' : undefined }}
          >
            <DealScaled scale={scale}><AnimatedTableCard card={c} animateIn={ci >= animateFrom} size="player" /></DealScaled>
          </div>
        ))}
        {shown && <HandBanner key={shown} moment={shown} left={fan / 2} />}
      </div>
      <span
        className={`${totalClass} text-white/90 font-bold ${boost > 1 ? 'leading-none' : ''} ${down.length === 0 ? 'invisible' : ''}`}
        style={{ zoom: labelZoom(boost) }}
        data-testid="hand-total"
      >{down.length === 0 ? '0' : handValueStr(down)}</span>
    </div>
  )
}

/** Two cards making 21 on a hand that was not split: a blackjack. */
function isNatural(cards: Card[], split: boolean): boolean {
  return !split && cards.length === 2 && handValueStr(cards) === '21'
}

/** The moments a hand can have: the two that end it, and being paid. */
export type HandMoment = 'blackjack' | 'bust' | 'win'

const MOMENT_STYLE: Record<HandMoment, { key: string; className: string }> = {
  blackjack: { key: 'casino.bot.blackjack', className: 'bg-gold-bright text-on-gold' },
  bust: { key: 'casino.bot.bust', className: 'bg-[#c8102e] text-white' },
  win: { key: 'casino.table.resultWin', className: 'bg-[#15803d] text-white' },
}

/**
 * The small result tag on one hand of a split. Solid, in the plates' colours:
 * red letters on a see-through black ran into the pips underneath.
 */
function splitTagClass(profit: number): string {
  return profit > 0 ? 'bg-[#15803d] text-white' : profit < 0 ? 'bg-[#c8102e] text-white' : 'bg-[#26282e] text-white'
}

/**
 * What happened to a hand, said on the hand.
 *
 * A blackjack, a bust and a win used to be a word in small type under the
 * cards, the same size as the name. At a table they are the three things
 * everybody looks up for — so each is a plate across the cards the moment it
 * happens, and a blackjack gets one sweep of light.
 *
 * It enters by scale, never by opacity: a result must be readable even if an
 * animation frame is dropped (the rule this table follows for every result).
 */
export function HandBanner({ moment, left }: {
  moment: HandMoment
  /** The centre of the hand's fan, from the left edge of its box. */
  left: number
}) {
  const { t } = useTranslation()
  const reduced = useReducedMotion()
  const style = MOMENT_STYLE[moment]
  return (
    <motion.div
      className="absolute z-20 pointer-events-none"
      style={{ left, bottom: -2, x: '-50%' }}
      initial={reduced ? false : { scale: 0.3, rotate: -14 }}
      animate={{ scale: 1, rotate: -5 }}
      transition={{ type: 'spring', stiffness: 520, damping: 17 }}
      data-testid="hand-banner"
      data-moment={moment}
    >
      <div className={`relative overflow-hidden rounded-md px-2.5 py-1 text-[0.8125rem] font-black uppercase tracking-[0.08em] whitespace-nowrap
        shadow-[0_3px_0_rgba(0,0,0,.35),0_6px_14px_rgba(0,0,0,.45)] ${style.className}`}>
        {t(style.key).replace(/!$/, '')}
        {moment === 'blackjack' && !reduced && (
          <motion.span
            aria-hidden
            className="absolute inset-y-0 w-1/3 bg-white/70 skew-x-[-20deg]"
            initial={{ left: '-40%' }}
            animate={{ left: '120%' }}
            transition={{ duration: 0.7, delay: 0.25, ease: 'easeInOut' }}
          />
        )}
      </div>
    </motion.div>
  )
}

/**
 * How a seat's hands share its slot.
 *
 * One hand sits on the two-card base in the middle of the slot and may fan
 * into the free half to its right. Split hands divide the slot evenly, but a
 * hand is never narrower than two readable cards: three or four hands run over
 * the slot's edges into the free felt beside it instead of being squeezed until
 * a card hides the one under it. Either way the seat itself keeps its width, so
 * a split no longer pushes every other seat along the table — it used to, four
 * times per re-split.
 */
function handBoxes(slotWidth: number, hands: number): { width: number; reach: number } {
  if (hands <= 1) return { width: HAND_BASE, reach: HAND_BASE + Math.max(0, (slotWidth - HAND_BASE) / 2 - 4) }
  // A split hand's box is two cards wide and stays that wide: further cards
  // tighten the fan inside it, so a hit never moves the hand beside it.
  return { width: HAND_BASE, reach: HAND_BASE }
}

/** Height of one split hand: its cards and the total under them. */
const SPLIT_HAND_HEIGHT = TABLE_CARD.height + 22
const SPLIT_ROW_GAP = 8

/**
 * How split hands are laid out so that they never leave their seat.
 *
 * They used to sit in one row, each at full size, and "run over the slot's
 * edges into the free felt beside it". Beside it was the next player: two
 * hands at a five-seat table already lay on the neighbour's cards, and four
 * covered both neighbours (Darius, 17 Nov 2026).
 *
 * Up to two hands share one row. From the third on there are two rows — a
 * second row costs height, which the felt above a seat has, where a longer
 * row costs width, which it does not. Then the whole group is scaled to the
 * seat's width, and to a height that stops short of the dealer.
 *
 * On an upright phone the player's own row has no neighbour — the other
 * players sit in a row of their own above it — and there the hands had the
 * height against them instead: four hands in two rows were scaled to 0.67,
 * cards 34px wide and totals in 6px type, with the felt free on both sides.
 * A seat that is told it has the row to itself (`wide`) lays its hands in one
 * row across that room.
 *
 * @param slotWidth - The seat's width, in table units
 * @param hands - How many hands the seat holds
 * @param wide - Room the hands may take instead of the seat's own width, when
 *   nobody sits beside it; they then stand in one row
 */
function splitLayout(slotWidth: number, hands: number, wide?: number): {
  perRow: number; rows: number; width: number; height: number; scale: number
} {
  if (wide !== undefined && wide > slotWidth && hands > 2) {
    const width = hands * HAND_BASE + (hands - 1) * SPLIT_GAP
    return { perRow: hands, rows: 1, width, height: SPLIT_HAND_HEIGHT, scale: Math.min(1, (wide - 8) / width) }
  }
  const perRow = hands <= 2 ? hands : Math.ceil(hands / 2)
  const rows = Math.ceil(hands / perRow)
  const width = perRow * HAND_BASE + (perRow - 1) * SPLIT_GAP
  const height = rows * SPLIT_HAND_HEIGHT + (rows - 1) * SPLIT_ROW_GAP
  const scale = Math.min(1, (slotWidth - 8) / width, SPLIT_MAX_HEIGHT / height)
  return { perRow, rows, width, height, scale }
}

/**
 * The result line under a seat — one style for every seat.
 *
 * The player's was large and heavy with a gold push and a plate for a
 * blackjack; a bot's was small, with a grey push and no plate. The same
 * information in two voices read as two kinds of seat. That this seat is the
 * player's is said by the star and the gold name.
 */
function resultClass(result: HandOutcome, profit: number): string {
  const tone = result === 'blackjack' ? 'bg-gold text-on-gold'
    : profit > 0 ? 'text-success'
    : profit < 0 ? 'text-error'
    : 'text-gold'
  return `text-[0.8125rem] font-extrabold whitespace-nowrap drop-shadow-lg px-2 rounded ${tone}`
}

/** Name + bankroll plate at the bottom of a seat block. */
function NamePlate({ name, bankroll, you }: { name: string; bankroll: number; you?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col items-center leading-tight">
      <span
        className={`text-[0.75rem] md:text-xs font-semibold whitespace-nowrap ${you ? 'text-gold-bright' : 'text-white/70'}`}
        style={{ zoom: 'var(--label-zoom, 1)' }}
      >
        {you ? `★ ${t('casino.table.you')}` : name}
      </span>
      {/* 60%, not 40%: on the felt's darker lower half the figure measured 3.8:1.
          Drawn back up with the name wherever the table is drawn small. */}
      <span className="text-[0.6875rem] text-white/60 tabular-nums [.stacked-bots_&]:hidden" style={{ zoom: 'var(--label-zoom, 1)' }}>{formatDollar(bankroll)}</span>
    </div>
  )
}

// ─── The seat every player shares ────────────────────

/**
 * Room for a seat's cards and their total. A split adds a label above and
 * "doubled" below; those run over the top into the open felt, so the room
 * — and with it every betting circle — stays where it is.
 */
const CARDS_ROOM = TABLE_CARD.height + 28
/** How tall a seat's split hands may stand: the room, and the open felt above it. */
const SPLIT_MAX_HEIGHT = CARDS_ROOM + 44
/** The betting circle printed on the felt, and the room its chips stand in. */
export const SPOT_SIZE = 66
const SPOT_ROOM = SPOT_SIZE + 26
/**
 * A betting circle as it is printed on real felt: a gold ring with a fine
 * second ring inside it, and the cloth a shade darker within — not a white
 * outline drawn over the table.
 */
const PRINTED_SPOT = 'border-gold/55 bg-black/[.08] shadow-[inset_0_0_0_4px_rgba(0,0,0,.10),inset_0_0_0_5px_rgba(236,200,115,.28)]'

/**
 * One seat at the table, the same for everybody who sits at it.
 *
 * The parts have fixed heights, top to bottom: the cards, the betting circle,
 * one line for what is happening (a bot's "Stand", then the result), the name.
 * That is what puts every betting circle on the same curve. The player's seat and a bot's seat used to be two
 * different stacks of parts — a bot had a status badge under its name, the
 * player a taller result line — and the row was aligned at the bottom, so the
 * player's chip stood higher than the chip of the bot beside it (Darius,
 * 16 Nov 2026: "Es sollte alles symmetrisch an einer Rundung am Tisch
 * platziert sein").
 *
 * The cards lie between the circle and the dealer and the chips are in front
 * of the player, as on a table.
 */
function SeatShell({ testid, slotWidth, dimmed = false, active = false, cards, spot, result, name, status }: {
  testid: string
  slotWidth: number
  dimmed?: boolean
  active?: boolean
  cards?: React.ReactNode
  spot: React.ReactNode
  result?: React.ReactNode
  name?: React.ReactNode
  status?: React.ReactNode
}) {
  const reduced = useReducedMotion()
  return (
    <div
      className={`relative flex flex-col items-center transition-opacity ${dimmed ? 'opacity-40' : ''}`}
      style={{ width: slotWidth }}
      data-testid={testid}
    >
      <div className="flex items-end justify-center" style={{ height: CARDS_ROOM }}>{cards}</div>
      <div className="relative flex items-end justify-center w-full" style={{ height: SPOT_ROOM }}>
        {/* Whose turn it is, said on the betting circle — as on a live table.
            It used to be a glowing rectangle round the whole seat, which at
            the outer seats ran over the rim and, round a split hand's own
            frame, drew one box inside another (design review, 17 Nov 2026). */}
        {active && (
          <motion.span
            aria-hidden
            data-testid="seat-turn"
            className="absolute bottom-0 left-1/2 rounded-full pointer-events-none border-2 border-gold"
            style={{
              width: SPOT_SIZE, height: SPOT_SIZE, marginLeft: -SPOT_SIZE / 2,
              boxShadow: '0 0 0 4px rgba(212,168,71,.22), 0 0 22px rgba(212,168,71,.55)',
            }}
            // Opacity loops survive `reducedMotion` — it only disables transform
            // and layout — so this one has to be switched off by hand. A pulse is
            // the kind of motion you cannot look away from.
            animate={reduced ? { opacity: 1 } : { opacity: [0.55, 1, 0.55] }}
            transition={reduced ? { duration: 0 } : { duration: 1.5, repeat: Infinity }}
          />
        )}
        {spot}
      </div>
      {/* One line, there from the deal on: what the seat is doing, and at
          settlement what it won or lost. Inserted only when there was a result
          it pushed every seat's cards up in the same frame. */}
      <div className="flex items-center justify-center" style={{ height: 26 }} data-testid="seat-result">
        {/* Drawn back up in the phone's small bots' row, like the names. */}
        <span className="inline-flex" style={{ zoom: 'var(--label-zoom, 1)' }}>{result ?? status}</span>
      </div>
      <div className="flex items-center justify-center" style={{ height: 36 }}>{name}</div>

    </div>
  )
}

/**
 * The betting circle and what stands in it.
 *
 * The circle is printed on the felt for every seat, taken or not. While bets
 * are placed the player's own circles are buttons: a click puts the chips on
 * that hand alone (the circle turns gold), a second click lets go, and the
 * small × takes the hand off the table.
 */
function BetSpot({ amount, outcome = null, payout, pick, insurance }: {
  amount: number
  insurance?: InsuranceBet
  outcome?: ChipOutcome
  payout?: number
  pick?: SeatPick
}) {
  const { t } = useTranslation()
  return (
    <>
      <span
        aria-hidden
        className={`absolute bottom-0 left-1/2 -translate-x-1/2 rounded-full border-2 transition-[border-color,box-shadow,background-color] duration-150
          ${pick?.selected ? 'border-gold bg-gold/10 shadow-[0_0_0_4px_rgba(212,168,71,.22)]' : PRINTED_SPOT}`}
        style={{ width: SPOT_SIZE, height: SPOT_SIZE }}
        data-testid="bet-spot"
      />
      <div className="relative" style={{ marginBottom: (SPOT_SIZE - 46) / 2 }}>
        <ChipStack amount={amount} outcome={outcome} payout={payout} bare />
      </div>
      {insurance && <InsuranceChip bet={insurance} />}
      {pick && (
        <>
          <button
            type="button"
            onClick={pick.onSelect}
            aria-pressed={pick.selected}
            aria-label={t('casino.table.handNo', { n: pick.index + 1 })}
            data-testid={`box-${pick.index + 1}`}
            className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded-full cursor-pointer hover:bg-white/10"
            style={{ width: SPOT_SIZE, height: SPOT_SIZE }}
          />
          {pick.onClose && (
            <button
              type="button"
              onClick={pick.onClose}
              aria-label={t('casino.table.removeHand', { n: pick.index + 1 })}
              data-testid={`box-close-${pick.index + 1}`}
              className="absolute z-10 w-7 h-7 rounded-full bg-black/75 border border-white/30 text-white/85
                text-base leading-none font-bold cursor-pointer hover:bg-[#c8102e] hover:border-transparent transition-colors"
              style={{ bottom: SPOT_SIZE - 14, left: `calc(50% + ${SPOT_SIZE / 2 - 10}px)` }}
            >×</button>
          )}
        </>
      )}
    </>
  )
}

/**
 * A seat nobody sits at: its betting circle, and — when the player may take
 * another hand — a plus in it. One click and the seat is theirs.
 */
export function EmptySeat({ seat, slotWidth = 200, onOpen }: {
  /** The seat's number at the table, from 0. */
  seat: number
  slotWidth?: number
  /** Present when the player may open a hand here. */
  onOpen?: () => void
}) {
  const { t } = useTranslation()
  return (
    <SeatShell
      testid="empty-seat"
      slotWidth={slotWidth}
      spot={onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={t('casino.table.addHand')}
          data-testid={`seat-open-${seat + 1}`}
          className="absolute bottom-0 left-1/2 -translate-x-1/2 grid place-items-center rounded-full border-2 border-dashed border-gold/60 text-gold-bright
            text-3xl leading-none font-semibold cursor-pointer transition-colors hover:bg-gold hover:text-on-gold hover:border-solid hover:border-gold"
          style={{ width: SPOT_SIZE, height: SPOT_SIZE }}
        >+</button>
      ) : (
        <span
          aria-hidden
          className={`absolute bottom-0 left-1/2 -translate-x-1/2 rounded-full border-2 ${PRINTED_SPOT}`}
          style={{ width: SPOT_SIZE, height: SPOT_SIZE }}
          data-testid="bet-spot"
        />
      )}
    />
  )
}

// ─── Human Seat ──────────────────────────────────────

interface HumanSeatProps {
  humanHands: Card[][]
  humanVisibleCards: number
  activeHandIndex: number
  currentBet: number
  bankroll: number
  handDoubled: Set<number>
  isSurrendered: boolean
  humanSettlement: { result: HandOutcome; profit: number } | null
  gameStep: GameStep
  isActivePlayer: boolean
  isDimmed: boolean
  isDealPhase: boolean
  /** Width of this seat's slot on the table, in table units. */
  slotWidth?: number
  /**
   * While betting: this hand can be picked (the chips then go on it alone),
   * taken off the table, and — on the player's last hand — joined by another.
   */
  pick?: SeatPick
  /**
   * How each of this seat's hands ended, in the order of `humanHands`; read
   * after a split, where the seat's one figure cannot say which hand won.
   */
  handResults?: (HandSettlement | undefined)[]
  /** The side bet lying beside this box's bet. */
  insurance?: InsuranceBet
  /** Room split hands may take when nobody sits beside this seat (see `splitLayout`). */
  splitWidth?: number
  /**
   * This box's number, from 1, when the player holds several: the label under
   * its circle for the whole round, not only while bets are placed.
   */
  handNumber?: number
  /**
   * Whether this box carries the player's name and bankroll. With several
   * boxes only one does: three "★ YOU $5,212.50" in a row read as three
   * players with the same stack.
   */
  plate?: boolean
  /** The seat has room for whole words ("Surrender", not "Surr"). */
  fullWords?: boolean
}

/** What a hand on the felt offers while bets are placed. */
export interface SeatPick {
  /** Which of the player's hands this is, from 0. */
  index: number
  /** Chips go on this hand only. */
  selected: boolean
  /** Show "Hand n" — the player holds more than one. */
  numbered: boolean
  onSelect: () => void
  /** Present when the hand may be removed. */
  onClose?: () => void
}

export function HumanSeat({
  humanHands,
  humanVisibleCards,
  activeHandIndex,
  currentBet,
  bankroll,
  handDoubled,
  isSurrendered,
  humanSettlement,
  gameStep,
  isActivePlayer,
  isDimmed,
  slotWidth = 200,
  pick,
  handResults,
  insurance,
  splitWidth,
  handNumber,
  plate = true,
  fullWords = true,
}: HumanSeatProps) {
  const { t } = useTranslation()
  const reduced = useReducedMotion()
  const isSplit = humanHands.length > 1
  const humanCards = humanHands[activeHandIndex] ?? []
  // What lies on the table: one bet per hand, two on a doubled one. The chip
  // used to show the opening bet only, so doubling $20 still read $20.
  const stake = currentBet * humanHands.reduce((n, _, i) => n + (handDoubled.has(i) ? 2 : 1), 0)
  const box = handBoxes(slotWidth, humanHands.length)
  const split = splitLayout(slotWidth, humanHands.length, splitWidth)
  const boost = labelBoost(split.scale)
  // Settled, and on the felt as settled until the next bet.
  const settled = isSettledStep(gameStep)
  // Where the chips go once the hand is settled. A surrender loses half the bet.
  const humanOutcome: ChipOutcome = !settled || !humanSettlement ? null
    : humanSettlement.result === 'surrender' ? 'half'
    : humanSettlement.result
  // A natural shows as soon as both cards are down, not at settlement.
  const shownCards = humanCards.slice(0, humanVisibleCards)
  const humanMoment: HandMoment | null = isNatural(shownCards, isSplit) ? 'blackjack'
    : humanOutcome === 'win' ? 'win' : null

  return (
    <SeatShell
      testid="human-seat"
      slotWidth={slotWidth}
      dimmed={isDimmed}
      active={isActivePlayer}
      cards={isSplit ? (
        // Laid out at full size and scaled as one piece about the point it
        // stands on, so it stays centred over the betting circle and inside
        // the seat. `shrink-0`: the seat's row must not squeeze it instead.
        <div
          className="shrink-0 flex flex-wrap content-end justify-center"
          style={{
            width: split.width,
            columnGap: SPLIT_GAP,
            rowGap: SPLIT_ROW_GAP,
            transform: split.scale < 1 ? `scale(${split.scale})` : undefined,
            transformOrigin: 'bottom center',
          }}
          data-testid="split-hands"
          data-rows={split.rows}
        >
          <DealScaled scale={split.scale}>
          {humanHands.map((hand, i) => {
            const playing = gameStep === 'human_playing'
            const isActive = playing && i === activeHandIndex
            // How this hand ended. The seat's line gives the box's net figure;
            // which hand won and which lost was nowhere.
            const ended = settled ? handResults?.[i] : undefined
            return (
              <motion.div
                key={`hand-${i}`}
                // The hands do not slide: their boxes are where they will stay,
                // and the cards are dealt into them.
                initial={reduced ? false : { scale: 0.96 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className={`relative flex flex-col items-center transition-opacity duration-500 ease-out
                  ${playing && !isActive ? 'opacity-45' : ''}`}
                style={{ width: HAND_BASE, height: SPLIT_HAND_HEIGHT }}
                data-testid="split-hand"
                data-active={isActive}
                aria-label={t('casino.table.handNo', { n: i + 1 })}
              >
                <Hand cards={hand} animateFrom={1} totalClass="text-[0.8125rem]" width={box.width} reach={box.reach} boost={boost}
                  moment={ended?.result === 'win' ? 'win' : null} />
                {/* Which hand is being played: a line of light under it. A
                    frame round the cards was a box inside the seat's own
                    highlight, and at the edge of a seat it lay on the
                    neighbour. */}
                {isActive && (
                  <span aria-hidden className="absolute -bottom-0.5 left-2 right-2 h-[3px] rounded-full bg-gold shadow-[0_0_10px_rgba(212,168,71,.9)]" />
                )}
                {/* One corner, one under the other: "Doubled" and the result
                    side by side are wider than a hand in German. */}
                <span className="absolute top-1 right-1 z-30 flex flex-col items-end gap-0.5" style={{ zoom: boost > 1 ? boost : undefined }}>
                  {handDoubled.has(i) && (
                    <span className="rounded px-1 text-[0.625rem] font-bold bg-gold text-on-gold" data-testid="hand-doubled">
                      {t('casino.table.doubled')}
                    </span>
                  )}
                  {/* A win has its plate across the cards; the word again in
                      the corner was the same thing twice on one hand. */}
                  {ended && ended.result !== 'win' && (
                    <span
                      className={`rounded px-1 text-[0.625rem] font-bold ${splitTagClass(ended.profit)}`}
                      data-testid="split-hand-result"
                      data-result={ended.result}
                    >{t(SETTLEMENT_KEY[ended.result])}</span>
                  )}
                </span>
              </motion.div>
            )
          })}
          </DealScaled>
        </div>
      ) : (
        <Hand cards={shownCards} totalClass="text-sm" width={box.width} reach={box.reach} moment={humanMoment} />
      )}
      spot={<BetSpot amount={stake} outcome={humanOutcome} payout={humanSettlement?.profit} pick={pick} insurance={insurance} />}
      /*
        The result, in a line whose height is there from the deal on: inserted
        at settlement it pushed every seat's cards up in the same frame.
        Transform only — a frozen frame loop must leave it small-then-settling,
        never absent.
      */
      result={humanSettlement && settled ? (
        <motion.div
          initial={reduced ? false : { scale: 0.8 }}
          animate={{ scale: 1 }}
          className={resultClass(humanSettlement.result, humanSettlement.profit)}
          data-testid="human-settlement"
        >
          {/* The word is not always the result's own: see `settlementKey`. */}
          {t(settlementKey(humanSettlement, fullWords))} {humanSettlement.profit > 0 ? '+' : ''}{formatDollar(humanSettlement.profit)}
        </motion.div>
      ) : isSurrendered ? null : pick?.numbered || handNumber !== undefined ? (
        // With several boxes each is "Hand n" for the whole round: only one
        // of them carries the player's name.
        <span className={`text-[0.75rem] font-semibold uppercase tracking-wide ${pick?.selected ? 'text-gold-bright' : 'text-white/55'}`} data-testid="hand-number">
          {t('casino.table.handNo', { n: handNumber ?? (pick ? pick.index + 1 : 1) })}
        </span>
      ) : null}
      name={plate ? <NamePlate name={t('casino.table.you')} bankroll={bankroll} you /> : null}
      status={isSurrendered ? <span className="text-[0.65rem] text-warning font-semibold">{t('casino.table.surrendered')}</span> : null}
    />
  )
}

// ─── Bot Seat ────────────────────────────────────────

interface BotSeatProps {
  bot: BotPlayer
  botStatus: BotStatus
  botSettlement: BotRoundResult | undefined
  visibleLimit: number | undefined
  gameStep: GameStep
  isActivePlayer: boolean
  isDimmed: boolean
  activeSplitHand: number
  /** The split hands as they lie on the table now, from the replay of the bot's turn. */
  splitHands?: BotTurnHandView[]
  /** Width of this seat's slot on the table, in table units. */
  slotWidth?: number
  /** The seat has room for whole words ("Surrender", not "Surr"). */
  fullWords?: boolean
}

export function BotSeat({
  bot,
  botStatus,
  botSettlement,
  visibleLimit,
  gameStep,
  isActivePlayer,
  isDimmed,
  activeSplitHand,
  splitHands,
  slotWidth = 200,
  fullWords = true,
}: BotSeatProps) {
  const { t } = useTranslation()
  const reducedBot = useReducedMotion()
  const hasSplit = bot.hands.length > 1
  const showSplitHands = hasSplit && splitHands !== undefined
  // The chips on the spot are every bet the bot has out: a doubled hand is two
  // bets, a split is one per hand. It used to show the opening bet for the
  // whole round, so a bot that doubled $25 kept one chip and was then paid
  // $50 — right money, wrong picture. The engine plays a bot's turn in one go
  // and the table replays it, so the extra chips appear once the bot has acted.
  // Settled, and on the felt as settled until the next bet.
  const settled = isSettledStep(gameStep)
  const acted = settled || gameStep === 'dealer_playing' || (botStatus !== 'wait' && botStatus !== 'thinking')
  const botStake = acted && bot.hands.length > 0 ? bot.hands.reduce((sum, h) => sum + h.bet, 0) : bot.currentBet
  const single = handBoxes(slotWidth, 1)
  const split = handBoxes(slotWidth, showSplitHands ? splitHands.filter(v => v.cards.length > 0).length : 1)

  const botOutcome: ChipOutcome = !settled || !botSettlement ? null
    : botSettlement.result === 'surrender' && !hasSplit ? 'half'
    : botSettlement.profit > 0 ? 'win' : botSettlement.profit < 0 ? 'loss' : 'push'

  // What lies in front of the bot. Three cases: the split hands as the replay
  // has them now; the pair the engine has already split while the replay has
  // not started (shown still, from the turn log — after a re-split the first
  // cards of the final hands are not the two that were dealt); one hand.
  let cards: React.ReactNode = null
  if (gameStep !== 'betting') {
    if (showSplitHands) {
      // The same layout as the player's split hands: inside the seat, two
      // rows from the third hand on.
      const fit = splitLayout(slotWidth, splitHands.length)
      const boost = labelBoost(fit.scale)
      cards = (
        <div
          className="shrink-0 flex flex-wrap content-end justify-center"
          style={{
            width: fit.width,
            columnGap: SPLIT_GAP,
            rowGap: SPLIT_ROW_GAP,
            transform: fit.scale < 1 ? `scale(${fit.scale})` : undefined,
            transformOrigin: 'bottom center',
          }}
          data-testid="split-hands"
        >
          <DealScaled scale={fit.scale}>
          {splitHands.map((view, hi) => {
            const shownCards = view.cards
            if (shownCards.length === 0) return null

            // Results exist only once the replay has caught up with the engine,
            // which is when the settlement shows them.
            const hand = bot.hands[hi]
            const resultLabel = hand?.result === 'win' ? t('casino.table.resultWin') : hand?.result === 'push' ? t('casino.table.resultPush') : hand?.result === 'loss' ? t('casino.table.resultLoss') : hand?.result === 'blackjack' ? t('casino.table.resultBlackjack') : null
            const isHandActive = activeSplitHand === hi
            const hasActiveHand = activeSplitHand >= 0

            return (
              <motion.div key={`${bot.id}-h${view.id}`}
                // No `layout` and no sideways slide. Both moved hands that were
                // already on the table — and `layout` measures in screen pixels
                // inside a scene that is CSS-scaled, so the distances were wrong
                // as well. The boxes are fixed; the cards are dealt into them.
                initial={reducedBot ? false : { scale: 0.96 }}
                animate={{ scale: 1 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className={`relative flex flex-col items-center ${hasActiveHand && !isHandActive ? 'opacity-45' : ''}`}
                style={{ transition: 'opacity 0.4s ease', width: HAND_BASE, height: SPLIT_HAND_HEIGHT }}
                data-testid="split-hand"
                aria-label={t('casino.table.handShort', { n: hi + 1 })}>
                <Hand cards={shownCards} animateFrom={1} totalClass="text-[0.8125rem]" width={split.width} reach={split.reach} boost={boost}
                  moment={settled && hand?.result === 'win' ? 'win' : null} />
                {hasActiveHand && isHandActive && (
                  <span aria-hidden className="absolute -bottom-0.5 left-2 right-2 h-[3px] rounded-full bg-gold shadow-[0_0_10px_rgba(212,168,71,.9)]" />
                )}
                {/* A win has its plate across the cards; the corner said it a second time. */}
                {resultLabel && settled && hand?.result !== 'win' && (
                  <span className={`absolute top-1 right-1 z-30 rounded px-1 text-[0.625rem] font-bold ${splitTagClass(hand?.profit ?? 0)}`} style={{ zoom: boost > 1 ? boost : undefined }} data-testid="split-hand-result">{resultLabel}</span>
                )}
              </motion.div>
            )
          })}
          </DealScaled>
        </div>
      )
    } else if (hasSplit) {
      const pairCards = bot.turnLog?.[0]?.hands[0]?.cards
        ?? bot.hands.map(h => h.cards[0]).filter(Boolean).slice(0, 2)
      cards = <Hand cards={pairCards} animateFrom={pairCards.length} totalClass="text-sm" width={single.width} reach={single.reach} />
    } else {
      const hand = bot.hands[0]
      const visibleCards = hand && visibleLimit !== undefined ? hand.cards.slice(0, visibleLimit) : hand?.cards ?? []
      const moment: HandMoment | null = isNatural(visibleCards, false) ? 'blackjack'
        : settled && (botSettlement?.profit ?? 0) > 0 ? 'win' : null
      cards = <Hand cards={visibleCards} totalClass="text-sm" width={single.width} reach={single.reach} moment={moment} />
    }
  }

  return (
    <SeatShell
      testid="bot-seat"
      slotWidth={slotWidth}
      dimmed={isDimmed}
      active={isActivePlayer}
      cards={cards}
      spot={<BetSpot amount={botStake} outcome={botOutcome} payout={botSettlement?.profit} />}
      result={botSettlement && settled ? (
        <span className={resultClass(hasSplit || botSettlement.result !== 'blackjack' ? 'win' : 'blackjack', botSettlement.profit)} data-testid="bot-settlement">
          {hasSplit ? `${t('casino.table.total')}: ` : `${botSettlement.result === 'blackjack' ? t('casino.table.resultBlackjack') : botSettlement.result === 'win' ? t('casino.table.resultWin') : botSettlement.result === 'push' ? t('casino.table.resultPush') : botSettlement.result === 'surrender' ? t(fullWords ? 'casino.table.resultSurrenderFull' : 'casino.table.resultSurrender') : t('casino.table.resultLoss')} `}
          {botSettlement.profit > 0 ? '+' : ''}{formatDollar(botSettlement.profit)}
        </span>
      ) : null}
      name={<NamePlate name={bot.name} bankroll={bot.bankroll} />}
      status={gameStep === 'betting' ? undefined : <BotStatusBadge status={botStatus} />}
    />
  )
}
