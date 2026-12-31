import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { HandOutcome } from './useGameLoop'
import type { Card } from '../../engine/shoe/types'
import type { BotPlayer, BotRoundResult, BotTurnHandView } from '../../engine/casino-session/types'
import { DealerView } from './DealerView'
import { HumanSeat, BotSeat, EmptySeat } from './SeatView'
import { TableLegend } from './TableLegend'
import { FeltPrint } from './FeltPrint'
import { ShoeHousing, DiscardTray } from '../table/ShoeProgress'
import { DealFrom } from './CardComponents'
import type { InsuranceBet } from './InsuranceChip'
import { dealOrigin, dealerRest, dealerRoom, seatRest, shoeMouth } from './deal-origin'
import { fitTable, fitStackedTable, isStackedBox, tableMinWidth, visibleForBox, stackedBotZoom, stackedPlayerZoom, labelZoomFor, LABEL_ZOOM_MAX, STACKED_RAIL_ZOOM, TABLE_DESIGN, TABLE_MAX_SCALE, type TableFit, type BotStatus, type GameStep, type HandInfo } from './helpers'

/** Seats at the table: six, always all on the felt. */
const TABLE_SEATS = 6
/**
 * How far each seat is lifted off the bottom line, in table units: the seats
 * follow the curve of the table's rim, lowest in the middle. One curve for
 * every seat — the betting circles lie on it.
 */
const SEAT_ARC = [70, 20, 0, 0, 20, 70] as const

/** Space kept between the felt's rim and the edge of its box, on every side. */
const TABLE_GUTTER = 8

/**
 * Fit the table to whatever room it has been given.
 *
 * Returns the wrapper ref to attach and the fit to apply. Kept here rather than
 * in a shared hooks folder because nothing else needs it: the table is the only
 * screen drawn at a fixed design size.
 *
 * @param seats - Seats at the table; more seats need a wider scene
 * @param initial - The fit to draw before the box has been measured (see
 *   `CasinoTableProps.initialFit`)
 * @param arcOnly - Never the stacked layout (see `CasinoTableProps.layout`)
 */
function useTableFit(seats: number, bots: number, boxes: number, initial?: InitialTableFit, arcOnly = false): { ref: React.RefObject<HTMLDivElement | null>; fit: TableFit; stacked: boolean } {
  const ref = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<TableFit>(() => initial
    ? { scale: initial.scale, sceneWidth: initial.sceneWidth, sceneHeight: initial.sceneHeight }
    : { scale: 1, sceneWidth: TABLE_DESIGN.width, sceneHeight: TABLE_DESIGN.height })
  // An upright phone gets two rows of seats instead of one (see `isStackedBox`).
  const [stacked, setStacked] = useState(initial?.stacked ?? false)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return

    const measure = () => {
      const r = el.getBoundingClientRect()
      // The gutter keeps the rim and its shadow off the box's edge. It used to
      // be padding on the box, which the measurement included — so the felt was
      // fitted to the padded size and the padding did nothing.
      const box = { width: r.width - TABLE_GUTTER * 2, height: r.height - TABLE_GUTTER * 2 }
      const upright = !arcOnly && isStackedBox(box, typeof window === 'undefined' ? undefined : { width: window.innerWidth, height: window.innerHeight })
      setStacked(upright)
      const next = upright
        ? fitStackedTable(box, bots, boxes)
        : fitTable(box, TABLE_DESIGN, TABLE_MAX_SCALE, tableMinWidth(seats))
      // Only write when something actually moved. A ResizeObserver that feeds
      // state which resizes the observed box is a loop waiting to happen; this
      // is the exit condition.
      setFit(prev =>
        Math.abs(prev.scale - next.scale) < 0.001 &&
        Math.abs(prev.sceneWidth - next.sceneWidth) < 0.5 &&
        Math.abs(prev.sceneHeight - next.sceneHeight) < 0.5
          ? prev
          : next,
      )
    }

    measure()

    // ResizeObserver rather than a window listener: the table's box also
    // changes when the surrounding chrome does — a toolbar wrapping onto two
    // lines, the summary panel opening — and none of those resize the window.
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [seats, bots, boxes, arcOnly])

  return { ref, fit, stacked }
}

interface SeatLayoutEntry {
  type: 'bot' | 'human'
  bot?: BotPlayer
  seatIndex: number
}

/** A fit to draw with before the table's box is measured, and whether it is the upright layout. */
export interface InitialTableFit extends TableFit {
  stacked: boolean
}

interface CasinoTableProps {
  /**
   * The fit for the very first render, before the box is measured.
   *
   * On the client the measurement runs before the first paint and this is
   * never seen. A prerendered page is drawn without a measurement at all, and
   * without this the scene is its design size, 1120px wide — on a phone the
   * HTML showed the middle third of a felt. A page whose HTML matters passes
   * a small fit that holds on any screen.
   */
  initialFit?: InitialTableFit
  /**
   * `'arc'` keeps the one-arc layout whatever the screen. For a picture of
   * the table in a landscape box (the landing's feature tile): on an upright
   * phone `isStackedBox` goes by the screen, not the box, and the two-row
   * phone layout — made for a tall box — was squeezed into a short wide one.
   * The table one plays at never sets this.
   */
  layout?: 'auto' | 'arc'
  /** What the dealer's empty place says before a deal (see `DealerView`); the default is said only while betting. */
  dealerPrompt?: string | null
  dealerCards: Card[]
  dealerHoleRevealed: boolean
  gameStep: GameStep
  isDealPhase: boolean
  seatLayout: SeatLayoutEntry[]
  humanHands: Card[][]
  /** Box and split flag for each of `humanHands`; one unsplit box when omitted. */
  humanHandInfo?: HandInfo[]
  /** How many hands the player takes — what the table shows while betting. */
  boxes?: number
  /** Surrendered hands, by index into `humanHands`. */
  surrenderedHands?: Set<number>
  /** One settlement per box, once the round is settled. */
  humanBoxSettlements?: { result: HandOutcome; profit: number }[]
  /** One result per hand of `humanHands`, once the round is settled (see `VisibleState`). */
  humanHandSettlements?: { result: HandOutcome; profit: number }[]
  /**
   * The caller says the status line ("Bots playing…") under the felt when the
   * table is the upright phone's (see `STACKED_STATUS_MEDIA`), so the felt
   * does not carry it there. On that table the band between the dealer and
   * the other players is as tall as the legend and no taller: the line lay on
   * the top edge of their cards, and a third card covered part of it.
   */
  statusUnderFelt?: boolean
  humanVisibleCards: number
  activeHandIndex: number
  currentBet: number
  /** The bet on each of the player's boxes; `currentBet` on every box when omitted. */
  boxBets?: number[]
  /** While betting: the box the chips go on, or null for all. */
  selectedBox?: number | null
  /** The box insurance is being asked for, or -1. */
  insuranceBox?: number
  /** Each box's insurance as it lies on the felt, by box. */
  insuranceBets?: InsuranceBet[]
  /** The seat each of the player's boxes lies on; the player's seat and its neighbours when omitted. */
  boxSeats?: number[]
  /** While betting: pick a box, take one away, open one on a free seat. */
  onSelectBox?: (box: number) => void
  onCloseBox?: (box: number) => void
  onOpenSeat?: (seat: number) => void
  /** Whether the player may open one more hand (the setting, the bankroll, a free seat). */
  canOpenBox?: boolean
  handDoubled: Set<number>
  isSurrendered: boolean
  humanSettlement: { result: HandOutcome; profit: number } | null
  activeBotId: string | null
  botStatuses: Record<string, BotStatus>
  botResults: BotRoundResult[]
  botVisibleCards: Record<string, number>
  botActiveSplitHands: Record<string, number>
  botSplitHands: Record<string, BotTurnHandView[]>
  bankroll: number
  cardsRemaining: number
  cardsDealt: number
  discardCount: number
  totalCards: number
  penetration: number
  blackjackPays: number
  dealerHitsSoft17: boolean
}

/**
 * The casino table. A flow-based layout (not fixed coordinates): a top rail
 * holding the discard tray, dealer and shoe; the curved gold legend on the
 * open felt; and a centered row of self-sizing seat blocks. Every seat is one
 * block (chip · cards · total · name · status) so nothing overlaps, and cards
 * keep a single readable size — even when a hand is split or runs long.
 */
export function CasinoTable({
  initialFit,
  layout = 'auto',
  dealerPrompt,
  dealerCards,
  dealerHoleRevealed,
  gameStep,
  isDealPhase,
  seatLayout,
  humanHands,
  humanHandInfo,
  boxes = 1,
  surrenderedHands,
  humanBoxSettlements,
  humanHandSettlements,
  statusUnderFelt = false,
  humanVisibleCards,
  activeHandIndex,
  currentBet,
  boxBets,
  selectedBox = null,
  insuranceBox = -1,
  insuranceBets,
  boxSeats,
  onSelectBox,
  onCloseBox,
  onOpenSeat,
  canOpenBox = false,
  handDoubled,
  isSurrendered,
  humanSettlement,
  activeBotId,
  botStatuses,
  botResults,
  botVisibleCards,
  botActiveSplitHands,
  botSplitHands,
  bankroll,
  cardsRemaining,
  discardCount,
  totalCards,
  penetration,
  blackjackPays,
  dealerHitsSoft17,
}: CasinoTableProps) {
  void isDealPhase

  const { t } = useTranslation()

  const centerMessage =
    gameStep === 'bot_playing' ? t('casino.table.botsPlaying') :
    gameStep === 'dealer_playing' ? t('casino.table.dealerPlaying') :
    gameStep === 'insurance' ? t('casino.table.insuranceShort') : null

  // The player may hold several boxes; each takes a seat's room on the felt.
  const info: HandInfo[] = humanHandInfo ?? humanHands.map(() => ({ box: 0, split: humanHands.length > 1 }))
  const boxCount = gameStep === 'betting'
    ? Math.max(1, boxes)
    : Math.max(1, ...info.map(h => h.box + 1))
  // Three or four split hands stand in two rows, and at the two middle seats
  // the upper row lies on the legend printed above them. Cards on print is
  // what a table looks like — but the gold lettering showing through between
  // the hands read as clutter, so the print fades while such a hand is out.
  const middle = (seat: number) => seat === 2 || seat === 3
  const legendCovered = gameStep !== 'betting' && (
    seatLayout.some(e => e.type === 'bot' && e.bot && middle(e.seatIndex) && e.bot.hands.length >= 3)
    || (boxSeats ?? []).some((seat, box) => middle(seat) && info.filter(h => h.box === box).length >= 3)
    || (!boxSeats && seatLayout.some(e => e.type === 'human' && middle(e.seatIndex)) && info.length >= 3)
  )
  // The table has six seats and shows all six, taken or not.
  const slots = TABLE_SEATS
  const botCount = seatLayout.length - 1
  const { ref: fitRef, fit, stacked } = useTableFit(slots, botCount, boxCount, initialFit, layout === 'arc')
  // Where the cards come from: the shoe's mouth, on this scene.
  const scene = { width: fit.sceneWidth, height: fit.sceneHeight }
  const mouth = shoeMouth(fit.sceneWidth, stacked ? STACKED_RAIL_ZOOM : 1)
  // With several boxes one of them carries the player's name: the seat taken
  // in the setup. It used to be the middle box, so the name walked to another
  // chair as seats were opened. The middle one only where the own seat was
  // given up.
  const ownBox = (boxSeats ?? []).slice(0, boxCount).indexOf(seatLayout.find(e => e.type === 'human')?.seatIndex ?? -1)
  const plateBox = ownBox >= 0 ? ownBox : Math.floor((boxCount - 1) / 2)

  // Nothing here scrolls, and nothing needs to: `fitTable` never returns a
  // scene larger than the box. The wrapper used to keep `overflow-y-auto` for
  // the case of a box shorter than the scene's floor — which turned out to be
  // every ordinary laptop window, where it showed a scrollbar inside the table
  // and cut the dealer off above a scroll position that could not be reached.
  return (
    <div
      ref={fitRef}
      className="flex-1 relative min-h-0 flex items-center justify-center overflow-hidden"
      data-testid="casino-table"
    >
      {/*
        A box of the *scaled* size, with the scene pinned to its corner.

        A transformed element keeps its unscaled layout size. Left in the flow,
        a scene scaled to 0.35 still asked for 1120px of width: the wrapper
        scrolled 373px sideways on a phone, and as a flex item the scene was
        shrunk by the browser to whatever its contents happened to need, so the
        felt changed height while the cards were dealt. This box has the size
        the eye sees, and the scene inside it is out of flow.
      */}
      <div
        className="relative shrink-0"
        data-testid="felt-box"
        style={{ width: fit.sceneWidth * fit.scale, height: fit.sceneHeight * fit.scale }}
      >
      {/*
        Drawn once at `TABLE_DESIGN` and scaled to fit, rather than reflowed.

        It used to be `w-full max-w-[1120px]` with `flex-1` height, and both
        halves of that misbehaved on a large screen. The width stopped at
        1120px, so on a 3440px monitor the table sat as a third-width island
        while every card, chip and label inside it kept its hard-coded pixel
        size — the whole scene read as a postage stamp. The `flex-1` height
        meanwhile handed all the spare vertical space to the one middle band,
        stretching the felt into a large empty field between the legend and the
        seats.

        Now the width sets one scale for the whole scene and the height follows
        it, so the felt still fills its box exactly — but the cards, chips and
        labels grow with it instead of staying pinned to hard-coded pixels.
      */}
      <div
        className="absolute left-0 top-0 flex flex-col"
        data-testid="felt-table"
        style={{
          width: fit.sceneWidth,
          height: fit.sceneHeight,
          transform: `scale(${fit.scale})`,
          // From the corner of the sized box around it, which is what centres
          // the table; see the note on that box.
          transformOrigin: 'top left',
          // Upright, the deep curve of the wide table would cut into the
          // player's own hands at the bottom corners; the arc is shallower.
          borderRadius: stacked ? '14px 14px 50% 50% / 14px 14px 9% 9%' : '14px 14px 46% 46% / 14px 14px 32% 32%',
          // The felt reads from the theme now. `--color-felt` and `--color-wood` were
          // declared with the rest of the palette and referenced by nothing, while the
          // table painted its own copy of the same greens in hex — the same defect as
          // the chips, where four colour tokens sat unused next to grey rectangles.
          // The darker stops are derived from the token rather than re-typed, so
          // changing the felt in one place changes the whole table.
          background:
            'radial-gradient(ellipse 110% 80% at 50% -8%,' +
            ' var(--color-felt) 0%,' +
            ' color-mix(in srgb, var(--color-felt) 88%, black) 48%,' +
            ' color-mix(in srgb, var(--color-felt) 62%, black) 92%)',
          border: '12px solid var(--color-wood)',
          boxShadow: '0 0 0 2px #3d2510, 0 0 0 5px #6b4423, 0 12px 40px rgba(0,0,0,0.5), inset 0 0 80px rgba(0,0,0,0.22)',
          padding: stacked ? '14px 18px 30px' : '14px 18px 12px',
        }}
      >
        <FeltPrint />
        {/* Top rail: discard tray (outer-left) · dealer (center) · shoe (outer-right) */}
        <div className="grid items-start gap-2" style={{ gridTemplateColumns: '1fr auto 1fr' }}>
          <div className="justify-self-start" style={stacked ? { zoom: STACKED_RAIL_ZOOM } : undefined}>
            <DiscardTray cardCount={discardCount} totalCards={totalCards} pxPerCard={0.42} width={108} />
          </div>
          <DealFrom origin={dealOrigin(mouth, dealerRest(fit.sceneWidth))}>
            <DealerView dealerCards={dealerCards} dealerHoleRevealed={dealerHoleRevealed} emptyLabel={dealerPrompt === undefined && gameStep !== 'betting' ? null : dealerPrompt} room={dealerRoom(fit.sceneWidth, mouth)} />
          </DealFrom>
          <div className="justify-self-end" style={stacked ? { zoom: STACKED_RAIL_ZOOM } : undefined}>
            <ShoeHousing cardCount={cardsRemaining} totalCards={totalCards} penetration={penetration} />
          </div>
        </div>

        {/* Curved gold legend — sits in the UPPER part of the open felt so it
            keeps clear of the seats' betting spots below (a little overlap is
            fine once cards are out, but not during betting). */}
        {/*
          The status line ("Bots spielen…", "Dealer zieht…") used to be an
          absolute overlay pinned to the bottom of this band. On a short window
          the band shrinks, the legend is centred inside it, and its last line —
          INSURANCE PAYS 2 TO 1 — landed exactly where the overlay was pinned.
          Two texts on top of each other. The line is in normal flow now, under
          the legend, with its height reserved so the legend does not jump when
          the message comes and goes.

          Reserved for real since 12 Dec 2026: the row was `h-5` in a column
          that shrinks, so empty it was squeezed to 7px and with text it could
          not go under the text's 25 — the legend, printed on the cloth, moved
          9px up and back several times a hand. The row does not shrink now and
          is as tall as its line.

          The text stands at the top of its row, right under the legend: lower
          it ran onto the cards of the two middle seats in the languages whose
          line is longer than the gap between them.
        */}
        <div className="relative flex-1 min-h-0 flex flex-col items-center justify-center">
          <div
            className="w-[min(72%,520px)] transition-opacity duration-300"
            style={{ opacity: legendCovered ? 0.18 : 1 }}
            data-testid="table-legend"
            data-covered={legendCovered}
          >
            <TableLegend blackjackPays={blackjackPays} dealerHitsSoft17={dealerHitsSoft17} />
          </div>
          <div className="h-6 shrink-0 flex items-start justify-center pointer-events-none" aria-live="polite" data-testid="table-status">
            {centerMessage && !(stacked && statusUnderFelt) && (
              // On a phone held sideways the caller says it beside the felt:
              // here the line ran under the cards of the middle seats.
              <span className={`text-sm leading-none italic ${statusUnderFelt ? 'short:hidden' : ''} ${gameStep === 'insurance' ? 'text-gold font-semibold' : 'text-white/50'}`}>
                {centerMessage}
              </span>
            )}
          </div>
        </div>

        {/* The seats: six equal places along the curve of the table. A place
            has one width and one height for the whole session — seats used to
            size themselves to their cards, so a hit or a split in one seat
            moved every other seat along the row — and a place nobody sits at
            is still there, as a betting circle. */}
        {(() => {
          type Entry =
            | { kind: 'bot'; seat: number; bot: NonNullable<SeatLayoutEntry['bot']> }
            | { kind: 'box'; seat: number; box: number }
            | { kind: 'empty'; seat: number }

          const bots = new Map<number, NonNullable<SeatLayoutEntry['bot']>>()
          let playerSeat = 0
          for (const e of seatLayout) {
            if (e.type === 'bot' && e.bot) bots.set(e.seatIndex, e.bot)
            else if (e.type === 'human') playerSeat = e.seatIndex
          }
          // Where the player's boxes lie. Without seats from the caller: the
          // player's own seat, then the free seats nearest to it.
          let seatsOfBoxes = (boxSeats ?? []).slice(0, boxCount)
          if (seatsOfBoxes.length < boxCount) {
            const free = Array.from({ length: TABLE_SEATS }, (_, i) => i)
              .filter(i => !bots.has(i) && i !== playerSeat)
              .sort((a, b) => Math.abs(a - playerSeat) - Math.abs(b - playerSeat) || b - a)
            seatsOfBoxes = [playerSeat, ...free].slice(0, boxCount).sort((a, b) => a - b)
          }
          const entries: Entry[] = Array.from({ length: TABLE_SEATS }, (_, seat): Entry => {
            const bot = bots.get(seat)
            if (bot) return { kind: 'bot', seat, bot }
            const box = seatsOfBoxes.indexOf(seat)
            return box >= 0 ? { kind: 'box', seat, box } : { kind: 'empty', seat }
          })
          const mayOpen = gameStep === 'betting' && canOpenBox && !!onOpenSeat

          // 60 = the felt's border and padding on both sides.
          const inner = fit.sceneWidth - 60
          const renderSeat = (
            entry: Entry, slotWidth: number, lift: number,
            // Where the seat stands, for the flight of its cards from the shoe.
            place: { index: number; count: number; row: 'arc' | 'player' | 'bots'; zoom?: number; playerZoom?: number },
            // What only a seat with nobody beside it, or with room for words, gets.
            room: { splitWidth?: number; fullWords: boolean },
          ) => {
            const from = dealOrigin(mouth, seatRest(scene, { ...place, slot: slotWidth, lift }), place.zoom)
            if (entry.kind === 'empty') {
              return (
                <div key={`seat-${entry.seat}`} style={{ transform: `translateY(${-lift}px)` }}>
                  <EmptySeat seat={entry.seat} slotWidth={slotWidth} onOpen={mayOpen ? () => onOpenSeat!(entry.seat) : undefined} />
                </div>
              )
            }
            const isHuman = entry.kind === 'box'
            const box = isHuman ? entry.box : 0
            // This box's hands, as indices into the player's hands.
            const own = isHuman ? info.flatMap((h, k) => (h.box === box ? [k] : [])) : []
            const activeHere = own.indexOf(activeHandIndex)
            // Insurance is asked hand by hand: the hand in question is lit.
            const insuring = isHuman && gameStep === 'insurance' && boxCount > 1 && insuranceBox >= 0
            const isActivePlayer = isHuman
              ? (gameStep === 'human_playing' && (boxCount === 1 || activeHere >= 0)) || (insuring && box === insuranceBox)
              : entry.bot.id === activeBotId
            const isDimmed = (gameStep === 'bot_playing' && !isActivePlayer)
              || (isHuman && gameStep === 'human_playing' && boxCount > 1 && activeHere < 0)
              || (insuring && box !== insuranceBox)
            const boxHands = own.length > 0 ? own.map(k => humanHands[k] ?? []) : [[]]

            return (
              <div key={isHuman ? `human-seat-wrap-${entry.seat}` : entry.bot.id} style={{ transform: `translateY(${-lift}px)` }}>
                <DealFrom origin={from}>
                {isHuman ? (
                  <HumanSeat
                    humanHands={boxHands}
                    humanVisibleCards={humanVisibleCards >= 999 ? 999 : visibleForBox(humanVisibleCards, box, boxCount)}
                    activeHandIndex={boxHands.length > 1 ? activeHere : 0}
                    currentBet={boxBets?.[box] ?? currentBet}
                    insurance={insuranceBets?.[box]}
                    pick={gameStep === 'betting' && onSelectBox ? {
                      index: box,
                      selected: selectedBox === box,
                      numbered: boxCount > 1,
                      onSelect: () => onSelectBox(box),
                      onClose: boxCount > 1 && onCloseBox ? () => onCloseBox(box) : undefined,
                    } : undefined}
                    bankroll={bankroll}
                    handDoubled={new Set(own.flatMap((k, local) => (handDoubled.has(k) ? [local] : [])))}
                    isSurrendered={surrenderedHands ? own.some(k => surrenderedHands.has(k)) : box === 0 && isSurrendered}
                    humanSettlement={humanBoxSettlements?.[box] ?? (box === 0 ? humanSettlement : null)}
                    gameStep={gameStep}
                    isActivePlayer={isActivePlayer}
                    isDimmed={isDimmed}
                    isDealPhase={isDealPhase}
                    slotWidth={slotWidth}
                    handResults={humanHandSettlements && humanHandSettlements.length > 0 ? own.map(k => humanHandSettlements[k]) : undefined}
                    splitWidth={room.splitWidth}
                    handNumber={boxCount > 1 ? box + 1 : undefined}
                    plate={boxCount === 1 || box === plateBox}
                    fullWords={room.fullWords}
                  />
                ) : (
                  <BotSeat
                    bot={entry.bot}
                    botStatus={botStatuses[entry.bot.id] ?? 'wait'}
                    botSettlement={botResults.find(br => br.id === entry.bot.id)}
                    visibleLimit={botVisibleCards[entry.bot.id]}
                    gameStep={gameStep}
                    isActivePlayer={isActivePlayer}
                    isDimmed={isDimmed}
                    activeSplitHand={botActiveSplitHands[entry.bot.id] ?? -1}
                    splitHands={botSplitHands[entry.bot.id]}
                    slotWidth={slotWidth}
                    fullWords={room.fullWords}
                  />
                )}
                </DealFrom>
              </div>
            )
          }

          if (!stacked) {
            const slotWidth = Math.min(232, Math.floor(inner / TABLE_SEATS))
            // A table drawn small (an upright tablet) gets its labels drawn
            // back up, like the phone's row of other players.
            const zoom = labelZoomFor(fit.scale)
            return (
              <div
                className="shrink-0 flex items-end justify-center"
                data-testid="seat-row"
                style={zoom > 1 ? { ['--label-zoom' as string]: zoom } : undefined}
              >
                {entries.map((e, i) => renderSeat(e, slotWidth, SEAT_ARC[e.seat],
                  { index: i, count: entries.length, row: 'arc' }, { fullWords: zoom === 1 }))}
              </div>
            )
          }
          // An upright phone has no room for six places side by side: the
          // other players sit in a smaller row of their own, the player's
          // hands below at full size, and one free place beside them stands
          // for the seats that can still be taken.
          const others = entries.filter(e => e.kind === 'bot')
          const mine = entries.filter(e => e.kind === 'box')
          const nextFree = mayOpen ? entries.find(e => e.kind === 'empty') : undefined
          const botZoom = stackedBotZoom(others.length)
          const botSlot = Math.min(220, Math.floor(inner / botZoom / Math.max(1, others.length)))
          // Felt that a tall phone leaves over goes to the hand being played.
          const myRowZoom = stackedPlayerZoom(fit, others.length, boxCount)
          const mySlot = Math.min(260, Math.floor(inner / myRowZoom / (mine.length + (nextFree ? 1 : 0))))
          const myCount = mine.length + (nextFree ? 1 : 0)
          // The player's own labels on a phone: the name measured 8px and the
          // totals of a split under 6. One box has the row to itself and takes
          // the full zoom; several boxes stand close, and a result line must
          // not reach into the next one.
          const myZoom = Math.min(mine.length > 1 ? 1.15 : LABEL_ZOOM_MAX, labelZoomFor(fit.scale * myRowZoom))
          return (
            <>
              {others.length > 0 && (
                <div
                  className="stacked-bots shrink-0 flex items-end justify-center mb-2"
                  data-testid="bot-row"
                  // The row is drawn small so five players fit a phone; their
                  // names are drawn back up, or they are five-pixel type
                  // nobody can read. The bankroll gives its line to the name.
                  style={{ zoom: botZoom, ['--label-zoom' as string]: Math.min(1.7, 1 / botZoom) }}
                >
                  {others.map((e, i) => renderSeat(e, botSlot, 0,
                    { index: i, count: others.length, row: 'bots', zoom: botZoom, playerZoom: myRowZoom }, { fullWords: false }))}
                </div>
              )}
              <div
                className="shrink-0 flex items-end justify-center"
                data-testid="player-row"
                style={{ zoom: myRowZoom > 1 ? myRowZoom : undefined, ['--label-zoom' as string]: myZoom > 1 ? myZoom : undefined }}
              >
                {mine.map((e, i) => renderSeat(e, mySlot, 0,
                  { index: i, count: myCount, row: 'player', zoom: myRowZoom },
                  // Alone in the row, split hands may use all of it.
                  { splitWidth: mine.length === 1 && !nextFree ? Math.floor(inner / myRowZoom) : undefined, fullWords: mine.length === 1 }))}
                {nextFree && renderSeat(nextFree, mySlot, 0, { index: mine.length, count: myCount, row: 'player', zoom: myRowZoom }, { fullWords: true })}
              </div>
            </>
          )
        })()}
      </div>
      </div>
    </div>
  )
}
