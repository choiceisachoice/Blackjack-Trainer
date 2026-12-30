import { rampUnits } from '../betting/bet-ramp'
import { calculateTrueCount } from '../counting/counting-engine'
import { Shoe } from '../shoe/shoe'
import type { Card } from '../shoe/types'
import { getHandValue, isBlackjack, isBust, isSoft } from '../rules/hand-utils'
import { getOptimalAction } from '../strategy/basic-strategy'
import { H17_STRATEGY, S17_STRATEGY } from '../strategy/basic-strategy-tables'
import { deviationsFor } from '../strategy/table-deviations'
import type { CasinoRules } from '../rules/types'
import { Action, DEFAULT_RULES } from '../rules/types'
import { getCountValue, getInitialRunningCount, getSystemById } from '../counting/counting-systems'
import { findMatchingDeviation, getDeviationAction } from '../counting/deviations'
import type { CountingSystemConfig, Deviation } from '../counting/types'
import { createBot, nextBotBet, pickBotProfiles, playBotTurn, refillBotBankroll } from './bot-player'
import type {
  BotPlayer,
  BotRoundResult,
  BotTurnStep,
  CasinoSessionConfig,
  CasinoSessionResult,
  DealResult,
  PlayerHandRecord,
} from './types'
import type { SessionEventRecorder } from '../../services/session-recorder'
import { MAX_PLAYER_HANDS } from './types'
import { CASINO_SNAPSHOT_VERSION, parseSnapshot } from './session-snapshot'
import { gradeForScore } from './session-scores'
import type { CasinoSessionSnapshot } from './session-snapshot'

/** Money to the cent, so a payout never carries floating-point dust. */
function toCents(amount: number): number {
  return Math.round(amount * 100) / 100
}

/** Maximum number of seats at the table. */
const MAX_SEATS = 6


/**
 * Checks if re-splitting aces is allowed for a given hand.
 * After splitting aces, each hand receives one card. If that card
 * is also an ace and the hand limit hasn't been reached, the player
 * may re-split.
 * @param handCards - The cards in the hand (should be exactly 2)
 * @param totalSplitHands - The current total number of player hands
 * @param maxSplitHands - The maximum allowed hands after splitting
 * @returns true if the hand contains two aces and re-split is allowed
 */
export function canReSplitAces(
  handCards: Card[],
  totalSplitHands: number,
  maxSplitHands: number,
): boolean {
  return (
    handCards.length === 2 &&
    handCards[0].rank === 'A' &&
    handCards[1].rank === 'A' &&
    totalSplitHands < maxSplitHands
  )
}

/**
 * Core engine for the Casino Session Simulator.
 *
 * Manages a multi-player blackjack table with bot players, card counting,
 * bet evaluation, play evaluation, and session scoring.
 *
 * This engine is INDEPENDENT from the existing game-store.ts and GameEngine.
 * It reuses utility functions (Shoe, handValue, basicStrategy, deviations)
 * but manages its own state and game loop.
 */
export class CasinoSessionEngine {
  private config: CasinoSessionConfig
  private shoe: Shoe
  private countingSystem: CountingSystemConfig
  private allDeviations: Deviation[]

  /** Array of seats (null = empty seat). */
  private seats: (BotPlayer | null)[]
  private humanSeatIndex: number
  private usedBotNames: Set<string> = new Set()

  private runningCount: number = 0
  private cardsDealt: number = 0
  private totalCards: number

  private handHistory: PlayerHandRecord[] = []
  private currentHandNumber: number = 0

  /** How many hands the human is dealt per round (1–3). */
  private humanBoxes: number = 1
  /**
   * The seats the human's hands lie on, left to right. A hand is a seat at the
   * table like any other: it is dealt when the deal reaches it and played when
   * the play does, with whatever bots sit between the player's hands.
   */
  private humanBoxSeats: number[] = []
  private humanBankroll: number
  private peakBankroll: number
  private worstDrawdown: number = 0

  /** CasinoRules derived from session config (for basic strategy lookups). */
  private casinoRules: CasinoRules

  /** Optional event recorder for debug diagnostics. */
  private recorder: SessionEventRecorder | null

  /** Suit symbols for card formatting in recorder events. */
  private static readonly SUIT_SYM: Record<string, string> = {
    Hearts: '\u2665', Diamonds: '\u2666', Clubs: '\u2663', Spades: '\u2660',
  }

  /**
   * @param config - The table's rules and limits
   * @param recorder - Optional event recorder for debug diagnostics
   * @param restored - A checked snapshot to continue from; use `restore()`,
   *   which does the checking, rather than passing one here
   */
  constructor(config: CasinoSessionConfig, recorder?: SessionEventRecorder | null, restored?: CasinoSessionSnapshot) {
    this.config = config
    this.recorder = recorder ?? null
    this.humanBankroll = config.startingBankroll
    this.peakBankroll = config.startingBankroll
    this.countingSystem = getSystemById(config.countingSystem)
    // Without the S17 indices that contradict an H17 chart (11 v A, 15 v A).
    this.allDeviations = [...deviationsFor(config.dealerHitsSoft17 ? H17_STRATEGY : S17_STRATEGY)]
    this.humanSeatIndex = config.playerSeatIndex
    this.humanBoxSeats = [config.playerSeatIndex]
    this.totalCards = config.numDecks * 52

    this.casinoRules = {
      ...DEFAULT_RULES,
      numDecks: config.numDecks,
      penetration: config.penetration,
      dealerHitsSoft17: config.dealerHitsSoft17,
      blackjackPayout: config.blackjackPays,
      doubleAfterSplit: config.doubleAfterSplit,
      surrenderAllowed: config.surrenderAllowed ? 'late' : 'none',
      maxSplitHands: config.maxSplitHands,
    }

    // A restored table draws no random number here: no shuffle, no bots
    // sitting down. It goes on from exactly where the saved one stood.
    const savedShoe = restored ? Shoe.restore(config, restored.shoe) : null
    if (restored && savedShoe) {
      this.shoe = savedShoe
      this.seats = restored.seats
      this.usedBotNames = new Set(restored.usedBotNames)
      this.runningCount = restored.runningCount
      this.cardsDealt = restored.cardsDealt
      this.handHistory = restored.handHistory
      this.currentHandNumber = restored.currentHandNumber
      this.humanBoxSeats = restored.humanBoxSeats
      this.humanBoxes = restored.humanBoxSeats.length
      this.humanBankroll = restored.humanBankroll
      this.peakBankroll = restored.peakBankroll
      this.worstDrawdown = restored.worstDrawdown
      return
    }

    this.shoe = this.createShoe()
    this.seats = this.initializeSeats()
  }

  // ─── Snapshot ────────────────────────────────────────

  /**
   * The whole table as plain data: rules, shoe, count, bankroll, bots, the
   * seats of the player's hands and every hand recorded so far.
   *
   * Meant to be taken between hands. Taken mid-hand it is still a valid
   * table, but the cards on the felt are not part of it — they are simply
   * out of the shoe.
   *
   * @returns A deep copy, safe to keep and to put through `JSON.stringify`
   */
  snapshot(): CasinoSessionSnapshot {
    const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
    return {
      version: CASINO_SNAPSHOT_VERSION,
      config: copy(this.config),
      shoe: this.shoe.snapshot(),
      seats: copy(this.seats),
      usedBotNames: [...this.usedBotNames],
      runningCount: this.runningCount,
      cardsDealt: this.cardsDealt,
      handHistory: copy(this.handHistory),
      currentHandNumber: this.currentHandNumber,
      humanBoxSeats: [...this.humanBoxSeats],
      humanBankroll: this.humanBankroll,
      peakBankroll: this.peakBankroll,
      worstDrawdown: this.worstDrawdown,
    }
  }

  /**
   * Rebuilds an engine from `snapshot()`, in exactly the state it was taken in.
   *
   * @param snapshot - What `snapshot()` returned, typically after storage and `JSON.parse`
   * @param recorder - Optional event recorder for the hands still to come
   * @returns The engine, or null — never an exception — when the snapshot is
   *   from another version or is not a complete, consistent table
   */
  static restore(snapshot: unknown, recorder?: SessionEventRecorder | null): CasinoSessionEngine | null {
    const checked = parseSnapshot(snapshot)
    if (!checked) return null
    try {
      return new CasinoSessionEngine(checked.config, recorder, checked)
    } catch {
      return null
    }
  }

  /** Formats a Card as a readable string (e.g. "A\u2660"). */
  private fmtCard(card: Card): string {
    return `${card.rank}${CasinoSessionEngine.SUIT_SYM[card.suit] ?? card.suit}`
  }

  /** Formats an array of Cards as a string array. */
  private fmtCards(cards: Card[]): string[] {
    return cards.map(c => this.fmtCard(c))
  }

  // ─── Initialization ──────────────────────────────────

  private createShoe(): Shoe {
    return new Shoe({
      numDecks: this.config.numDecks,
      penetration: this.config.penetration,
    })
  }

  /**
   * Reshuffles the shoe and resets counting state.
   */
  reshuffle(): void {
    this.shoe.reset()
    this.cardsDealt = 0
    this.runningCount = getInitialRunningCount(
      this.countingSystem,
      this.config.numDecks,
    )
  }

  private initializeSeats(): (BotPlayer | null)[] {
    const seats: (BotPlayer | null)[] = new Array(MAX_SEATS).fill(null)

    // Find available seats (excluding human's seat)
    const availableSeats: number[] = []
    for (let i = 0; i < MAX_SEATS; i++) {
      if (i !== this.humanSeatIndex) {
        availableSeats.push(i)
      }
    }

    // Shuffle available seats
    for (let i = availableSeats.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [availableSeats[i], availableSeats[j]] = [availableSeats[j], availableSeats[i]]
    }

    // Place bots at random seats, each with a temperament of its own.
    const profiles = pickBotProfiles(this.config.numBots)
    for (let i = 0; i < this.config.numBots && i < availableSeats.length; i++) {
      const seatIdx = availableSeats[i]
      seats[seatIdx] = createBot(
        seatIdx,
        this.config.minBet,
        this.usedBotNames,
        `bot-${i}`,
        profiles[i],
      )
    }

    return seats
  }

  // ─── Card Drawing ────────────────────────────────────

  /**
   * Draws a card from the shoe and updates the running count.
   * All cards drawn through this method are automatically counted.
   * @returns The drawn card
   */
  drawCard(): Card {
    // Last resort, and only that: `shouldReshuffle` keeps a round from starting
    // short. But a table of six that all split and hit can still outrun any
    // estimate, and `Shoe.deal()` throws on an empty shoe — which left the table
    // in "dealing" or "playing" with dead controls and the bet lost. A fresh
    // shoe mid-round is what a pit does when the cards run out.
    if (this.shoe.remaining() === 0) this.reshuffle()
    const card = this.shoe.deal()
    this.cardsDealt++
    this.runningCount += getCountValue(card, this.countingSystem)
    return card
  }

  // ─── Shoe Management ─────────────────────────────────

  /**
   * Checks whether the shoe needs to be reshuffled based on penetration.
   * @returns true if the penetration threshold has been reached
   */
  shouldReshuffle(): boolean {
    if (this.cardsDealt >= this.totalCards * this.config.penetration) return true
    // The cut card is not the only reason to shuffle. With 2 decks at 85% a
    // round could start on 16 cards and need more: over 40,000 simulated
    // rounds with five bots, 8.8% of shoes ran dry mid-round. A round is not
    // started on fewer cards than it could plausibly use.
    return this.totalCards - this.cardsDealt < this.cardsARoundMayNeed()
  }

  /** The seat the human sat down at, from 0. Their first hand lies there. */
  getHumanSeatIndex(): number {
    return this.humanSeatIndex
  }

  /**
   * A generous estimate of one round's draw: five cards a hand for every
   * seat and the dealer. Above the average (about 2.7) on purpose — the cost
   * of shuffling a few cards early is nothing, the cost of running out is a
   * frozen table.
   */
  private cardsARoundMayNeed(): number {
    const bots = this.seats.filter(seat => seat !== null).length
    // Where the player may open hands on the free seats, count every one of
    // them. The shuffle is decided when a round ends, before the bets — and a
    // player who then opened five more hands used to push the next round over
    // the limit: the bets were sized on the count on screen, graded against a
    // fresh shoe, and the cards were shuffled with the money already down.
    const hands = this.config.multiHand ? Math.max(this.humanBoxes, MAX_SEATS - bots) : this.humanBoxes
    return (bots + hands + 1) * 5
  }

  /**
   * How many hands the human takes from the next round on.
   *
   * One player, several betting boxes: each is dealt, played and settled as a
   * hand of its own. The number also counts towards how many cards a round
   * may need, so a shoe is not started on too few.
   *
   * @param boxes - 1 to MAX_PLAYER_HANDS; anything else is clamped
   */
  setHumanBoxes(boxes: number): void {
    const wanted = Math.max(1, Math.min(MAX_PLAYER_HANDS, Math.floor(boxes) || 1))
    // The player's own seat first, then the free seats nearest to it.
    const free = this.getFreeSeats()
      .filter(s => s !== this.humanSeatIndex)
      .sort((a, b) => Math.abs(a - this.humanSeatIndex) - Math.abs(b - this.humanSeatIndex) || b - a)
    this.setHumanBoxSeats([this.humanSeatIndex, ...free.slice(0, wanted - 1)])
  }

  /**
   * Put the human's hands on these seats from the next round on.
   *
   * Seats a bot sits in, seats that do not exist and repeats are dropped; if
   * nothing is left the player keeps their own seat.
   *
   * @param seats - Seat indices, in any order
   */
  setHumanBoxSeats(seats: number[]): void {
    const free = new Set(this.getFreeSeats())
    const valid = [...new Set(seats)].filter(s => free.has(s)).sort((a, b) => a - b)
    this.humanBoxSeats = valid.length > 0 ? valid : [this.humanSeatIndex]
    this.humanBoxes = this.humanBoxSeats.length
  }

  /** The seats the human's hands lie on, left to right. */
  getHumanBoxSeats(): number[] {
    return [...this.humanBoxSeats]
  }

  /** Seats no bot sits in — the player's own among them. */
  getFreeSeats(): number[] {
    const free: number[] = []
    for (let i = 0; i < MAX_SEATS; i++) if (!this.seats[i]) free.push(i)
    return free
  }

  /** How many hands the human is dealt per round. */
  getHumanBoxes(): number {
    return this.humanBoxes
  }

  /**
   * Shuffle at the end of a round, if the cut card came out during it.
   *
   * This is when a casino shuffles: the round in play is finished, and the
   * shoe is changed before anybody bets on the next one. The table used to
   * shuffle inside the next deal instead — after the bet. A counter at a
   * running count of +6 put out a big bet on a shoe that no longer existed,
   * and saw the count they were betting on until the cards were already
   * coming out of a fresh one.
   *
   * @returns true if the shoe was shuffled
   */
  reshuffleAfterRound(): boolean {
    if (!this.shouldReshuffle()) return false
    this.reshuffle()
    this.recorder?.recordShuffle(this.currentHandNumber + 1)
    return true
  }

  /**
   * Reshuffles the shoe if the penetration threshold has been reached.
   * @returns true if a reshuffle occurred
   */
  reshuffleIfNeeded(): boolean {
    if (this.shouldReshuffle()) {
      this.reshuffle()
      return true
    }
    return false
  }

  // ─── Game State Getters ──────────────────────────────

  /** Returns the current running count. */
  getRunningCount(): number {
    return this.runningCount
  }

  /**
   * Returns the current true count (RC / remaining decks),
   * rounded to the nearest 0.5 for realism.
   */
  getTrueCount(): number {
    const remainingDecks = this.getRemainingDecks()
    if (remainingDecks < 0.25) return 0
    // The one rounding rule of the app: a quarter goes away from zero on both
    // sides, so −0.75 is −1 as +0.75 is +1, and never "-0".
    return calculateTrueCount(this.runningCount, remainingDecks)
  }

  /** Returns the number of remaining decks (as a decimal). */
  getRemainingDecks(): number {
    return (this.totalCards - this.cardsDealt) / 52
  }

  /** Returns the human player's current bankroll. */
  getHumanBankroll(): number {
    return this.humanBankroll
  }

  /** Returns the current hand number. */
  getCurrentHandNumber(): number {
    return this.currentHandNumber
  }

  /** Returns the full hand history. */
  getHandHistory(): PlayerHandRecord[] {
    return [...this.handHistory]
  }

  /** Returns the seat layout. */
  getSeats(): (BotPlayer | null)[] {
    return [...this.seats]
  }

  /** Returns the cards dealt count. */
  getCardsDealt(): number {
    return this.cardsDealt
  }

  /** Returns the total cards in the shoe. */
  getTotalCards(): number {
    return this.totalCards
  }

  // ─── Correct Action Determination ────────────────────

  /**
   * Calculates the correct bet based on the current true count and bet spread.
   * @param trueCount - The current true count
   * @returns The correct bet amount
   */
  getCorrectBet(trueCount: number): number {
    // The one ramp, shared with the Bet Spread drill (`engine/betting/bet-ramp.ts`).
    const bet = this.config.minBet * rampUnits(trueCount)
    return Math.min(bet, this.config.maxBet, this.humanBankroll)
  }

  /**
   * Determines the correct action for the player's hand.
   *
   * First checks for applicable deviations, then falls back to basic strategy.
   * @returns The correct action, whether it's a deviation, and the deviation name
   */
  /**
   * True when the session is played on basic strategy alone.
   *
   * In that mode there is no count, so nothing that depends on one may apply:
   * no deviations, no count prompts, no bet sizing, and insurance is always the
   * wrong bet. Each of those rules lives in its own method below and asks this
   * first, so the mode cannot be half-applied.
   */
  isBasicPlay(): boolean {
    return this.config.playStyle === 'basic'
  }

  /**
   * The play the hand is graded against: basic strategy, or the index play
   * the true count calls for. `basicAction` is always the chart's play, so a
   * review can show both where they differ.
   */
  getCorrectAction(
    playerCards: Card[],
    dealerUpCard: Card,
    trueCount: number,
    canSplit: boolean,
    canDouble: boolean,
    canSurrender: boolean,
  ): { action: Action; isDeviation: boolean; deviationName?: string; basicAction: Action } {
    const graded = this.correctActionRaw(playerCards, dealerUpCard, trueCount, canSplit, canDouble, canSurrender)
    // An index play that says "double" on a hand that cannot double (split at
    // a no-DAS table, no money for it) is a hit — the move the player can make.
    if (graded.action === Action.Double && !canDouble) {
      // Where the chart hits anyway, the converted play is the chart's play:
      // not a deviation, and not counted as one in the review.
      if (graded.basicAction === Action.Hit) return { action: Action.Hit, isDeviation: false, basicAction: Action.Hit }
      return { ...graded, action: Action.Hit }
    }
    return graded
  }

  private correctActionRaw(
    playerCards: Card[],
    dealerUpCard: Card,
    trueCount: number,
    canSplit: boolean,
    canDouble: boolean,
    canSurrender: boolean,
  ): { action: Action; isDeviation: boolean; deviationName?: string; basicAction: Action } {
    // The table allowing surrender is not enough: a split hand or a third card
    // takes it away, and grading against a button that is greyed out would mark
    // every answer wrong. The same holds for a split the hand cannot make (hand
    // limit, bankroll) and a double it cannot make (no DAS, bankroll).
    const bsAction = getOptimalAction(playerCards, dealerUpCard, this.rulesFor(canSurrender), canSplit, canDouble)

    // Without a count the index plays do not exist. Grading against them would
    // mark a correct basic-strategy decision wrong every time a deviation
    // situation came up — the one thing this mode must never do.
    if (this.isBasicPlay()) {
      return { action: bsAction, isDeviation: false, basicAction: bsAction }
    }

    // Pairs: if BS says Split, always split (hard-total deviations like
    // "16 vs 10" do NOT apply to pairs like 8,8). Only pair-specific
    // deviations (e.g. "10,10 vs 5") can override a split.
    if (bsAction === Action.Split && canSplit) {
      // Check for pair-specific deviations only (playerHand contains comma)
      const pairDevs = this.allDeviations.filter(d => d.playerHand.includes(','))
      const pairMatch = findMatchingDeviation(playerCards, dealerUpCard, pairDevs)
      if (pairMatch) {
        const devAction = getDeviationAction(playerCards, dealerUpCard, trueCount, pairDevs)
        if (devAction !== null && devAction !== bsAction) {
          return { action: devAction, isDeviation: true, deviationName: pairMatch.name, basicAction: bsAction }
        }
      }
      return { action: Action.Split, isDeviation: false, basicAction: bsAction }
    }

    // Non-pair hands: check ALL matching deviations (I18 first, then Fab4)
    const playDeviations = this.playDeviationsFor(bsAction, canSurrender)

    // Iterate through all deviations to find one that fires at this TC
    for (const dev of playDeviations) {
      const matching = findMatchingDeviation(playerCards, dealerUpCard, [dev])
      if (!matching) continue

      if (trueCount >= dev.trueCountThreshold) {
        // Standard deviation: the index action applies at/above the threshold.
        // An index split (10,10 v 5/6) needs a hand that can split; without
        // the money or below the hand limit the chart's play stands.
        if (dev.actionAbove === Action.Split && !canSplit) continue
        if (dev.actionAbove !== bsAction) {
          return { action: dev.actionAbove, isDeviation: true, deviationName: dev.name, basicAction: bsAction }
        }
      } else {
        // Reversed deviation (e.g. 12 vs 4/5/6, 13 vs 2/3): Basic Strategy is
        // Stand (actionAbove) and the real deviation is actionBelow (Hit),
        // applied BELOW the threshold. We only trust actionBelow when the
        // above-side equals BS, so a normal deviation's placeholder actionBelow
        // is never mistaken for a real reversed deviation.
        if (dev.actionAbove === bsAction && dev.actionBelow !== bsAction) {
          return { action: dev.actionBelow, isDeviation: true, deviationName: dev.name, basicAction: bsAction }
        }
      }
      // Don't break — a later deviation (e.g., Fab4) might fire
    }

    return { action: bsAction, isDeviation: false, basicAction: bsAction }
  }

  /** The table's rules with surrender switched off when this hand cannot surrender. */
  private rulesFor(canSurrender: boolean): CasinoRules {
    return canSurrender ? this.casinoRules : { ...this.casinoRules, surrenderAllowed: 'none' }
  }

  /**
   * The play deviations that exist for this hand, given whether it may surrender.
   *
   * The Illustrious 18 stand indices for 15 v 10, 16 v 10 and 16 v 9 are for
   * tables without surrender. Where the hand may surrender, basic strategy
   * already surrenders it, and surrendering (half the bet) beats standing at
   * every count, so those indices do not apply. The other way round, the Fab 4
   * are surrender plays and need a hand that may surrender.
   */
  private playDeviationsFor(bsAction: Action, canSurrender: boolean): Deviation[] {
    return this.allDeviations.filter(d =>
      d.playerHand !== '*'
      && !(d.isFab4 && !canSurrender)
      && !(d.isIllustrious18 && bsAction === Action.Surrender))
  }

  /**
   * Returns whether taking insurance is the correct decision.
   * Insurance is correct at TC >= +3 (I18 #1).
   */
  getCorrectInsurance(trueCount: number): boolean {
    if (this.isBasicPlay()) return false
    return trueCount >= 3
  }

  /**
   * Settles the insurance side bet and returns its net profit/loss.
   *
   * Insurance costs half the main bet and pays 2:1 when the dealer has a
   * blackjack. When taken and the dealer does NOT have blackjack, the
   * half-bet stake is lost.
   * @param mainBet - The player's main wager for the hand
   * @param taken - Whether the player took insurance
   * @param dealerHasBlackjack - Whether the dealer has a blackjack
   * @returns Net profit: win = +2×stake, loss = −stake, not taken = 0
   */
  settleInsurance(mainBet: number, taken: boolean, dealerHasBlackjack: boolean): number {
    if (!taken) return 0
    const stake = this.insuranceStake(mainBet)
    return dealerHasBlackjack ? stake * 2 : -stake
  }

  /**
   * Settles the insurance on several hands at once.
   *
   * Every stake is taken from the bankroll as it stands when the decision is
   * made. They used to be booked one after the other with the bankroll moving
   * in between: with $10 left after two $100 bets, the first insurance staked
   * $10 and won $20 on a dealer blackjack, and the second was then staked
   * with $30 of that win — money the player did not have when they chose.
   *
   * @param bets - The main wager of each hand, in table order
   * @param taken - Whether each hand was insured
   * @param dealerHasBlackjack - Whether the dealer has a blackjack
   * @returns Net result per hand: +2×stake, −stake, or 0 where not taken
   */
  settleInsurances(bets: readonly number[], taken: readonly boolean[], dealerHasBlackjack: boolean): number[] {
    return this.insuranceStakes(bets, taken).map(stake => {
      if (stake === 0) return 0
      return dealerHasBlackjack ? stake * 2 : -stake
    })
  }

  /** What each insured hand stakes: half its bet, or what the hands before it left over. */
  private insuranceStakes(bets: readonly number[], taken: readonly boolean[]): number[] {
    let left = this.humanBankroll
    return bets.map((bet, i) => {
      if (!taken[i]) return 0
      const stake = toCents(Math.max(0, Math.min(bet / 2, left)))
      left = toCents(left - stake)
      return stake
    })
  }

  /**
   * What insuring one hand costs, given the answers for the hands before it:
   * the very amount `settleInsurances` will book, so the price on the button
   * and the books cannot differ. 0 when the earlier hands used up the money.
   */
  insuranceCost(bets: readonly number[], taken: readonly boolean[], hand: number): number {
    return this.insuranceStakes(bets, bets.map((_, i) => i === hand || (i < hand && (taken[i] ?? false))))[hand] ?? 0
  }

  /**
   * What insuring a hand and every hand after it costs in full: the price of
   * one answer for all. 0 when the money does not reach for half of each bet,
   * so a table never offers "all" and then leaves some of them out.
   */
  insuranceCostFrom(bets: readonly number[], taken: readonly boolean[], from: number): number {
    const stakes = this.insuranceStakes(bets, bets.map((_, i) => i >= from || (taken[i] ?? false)))
    const full = bets.every((bet, i) => i < from || stakes[i] >= toCents(bet / 2))
    return full ? toCents(stakes.slice(from).reduce((a, b) => a + b, 0)) : 0
  }

  /**
   * What insuring a bet costs: half the bet, or what the player has left.
   *
   * It was `floor(bet / 2)` with no look at the bankroll. A $25 bet insured
   * $12 while surrendering the same hand returned $12.50, and a player who
   * had put everything on the hand could still "take" insurance — the stake
   * came out of money that was not there and the bankroll went negative. A
   * table lets you insure for less than half; it does not lend.
   *
   * @param mainBet - The player's main wager for the hand
   */
  insuranceStake(mainBet: number): number {
    return toCents(Math.max(0, Math.min(mainBet / 2, this.humanBankroll)))
  }

  /**
   * The count a bet placed now will be played at.
   *
   * Past the cut card the next round starts with a shuffle, so the count the
   * player can see is not the count their bet rides on. Grading the bet
   * against the old count marked the right play wrong — the minimum, because
   * a shuffle is coming — and a big bet right, though the hand is then dealt
   * off the top of a fresh shoe.
   */
  getCountForNextRound(): { runningCount: number; trueCount: number } {
    if (!this.shouldReshuffle()) return { runningCount: this.runningCount, trueCount: this.getTrueCount() }
    const runningCount = getInitialRunningCount(this.countingSystem, this.config.numDecks)
    return { runningCount, trueCount: calculateTrueCount(runningCount, this.config.numDecks) }
  }

  // ─── Bet Correctness ─────────────────────────────────

  /**
   * Checks if a player's bet is within acceptable tolerance.
   * @param playerBet - The bet the player placed
   * @param correctBet - The mathematically correct bet
   * @returns true if the bet is acceptable
   */
  isBetCorrect(playerBet: number, correctBet: number): boolean {
    if (correctBet === this.config.minBet) {
      return playerBet === this.config.minBet
    }
    const lowerBound = correctBet * 0.5
    const upperBound = correctBet * 1.5
    return playerBet >= lowerBound && playerBet <= upperBound
  }

  // ─── Deal a Complete Round ───────────────────────────

  /**
   * Deals a new round to all players at the table.
   *
   * Cards are dealt in casino order: left-to-right for round 1 (all face up),
   * then left-to-right for round 2 (face up for players, hole card for dealer).
   *
   * All bot cards are visible and counted — the human player must track them.
   *
   * @returns DealResult with all dealt cards and positions
   */
  dealNewRound(humanBoxes?: number | number[]): DealResult {
    if (Array.isArray(humanBoxes)) this.setHumanBoxSeats(humanBoxes)
    else if (humanBoxes !== undefined) this.setHumanBoxes(humanBoxes)
    const reshuffled = this.reshuffleIfNeeded()
    this.currentHandNumber++
    const hn = this.currentHandNumber

    if (reshuffled) this.recorder?.recordShuffle(hn)
    this.recorder?.recordNewHand(hn)

    // One list per hand the human plays. The first is also `humanCards`.
    const humanBoxCards: Card[][] = Array.from({ length: this.humanBoxes }, () => [])
    const humanCards: Card[] = humanBoxCards[0]
    const dealerCards: Card[] = []
    const botHands = new Map<string, Card[]>()
    const allDealtCards: Card[] = []

    // Prepare bots for new round
    for (const seat of this.seats) {
      if (seat && seat.isActive) {
        // Only refill when the bot can't afford the minimum bet
        if (seat.bankroll < this.config.minBet) {
          refillBotBankroll(seat, this.config.minBet, this.usedBotNames)
        }
        seat.currentBet = nextBotBet(seat, this.config.minBet, this.config.maxBet)
        seat.bankroll -= seat.currentBet
        seat.hands = [{
          cards: [],
          bet: seat.currentBet,
          isDoubled: false,
          isSplit: false,
          isBusted: false,
          isStanding: false,
        }]
        botHands.set(seat.id, [])
        this.recorder?.recordBetPlaced(`bot:${seat.name}`, seat.currentBet, seat.currentBet, this.getTrueCount(), hn)
      }
    }

    // Round 1: One card to each seat (left to right), then dealer
    for (let seatIdx = 0; seatIdx < MAX_SEATS; seatIdx++) {
      const box = this.humanBoxSeats.indexOf(seatIdx)
      if (box >= 0) {
        // One of the human's hands: dealt where it sits, like any seat.
        const card = this.drawCard()
        humanBoxCards[box].push(card)
        allDealtCards.push(card)
        this.recorder?.recordCardDealt(box === 0 ? 'human' : `human_hand_${box + 1}`, this.fmtCard(card), hn, this.runningCount, this.getTrueCount())
      } else {
        const bot = this.seats[seatIdx]
        if (bot && bot.isActive) {
          const card = this.drawCard()
          bot.hands[0].cards.push(card)
          const botCards = botHands.get(bot.id)!
          botCards.push(card)
          allDealtCards.push(card)
          this.recorder?.recordCardDealt(`bot:${bot.name}`, this.fmtCard(card), hn, this.runningCount, this.getTrueCount())
        }
      }
    }
    // Dealer's up card
    const dealerUpCard = this.drawCard()
    dealerCards.push(dealerUpCard)
    allDealtCards.push(dealerUpCard)
    this.recorder?.recordCardDealt('dealer_up', this.fmtCard(dealerUpCard), hn, this.runningCount, this.getTrueCount())

    // Round 2: Second card to each seat (left to right), then dealer hole card
    for (let seatIdx = 0; seatIdx < MAX_SEATS; seatIdx++) {
      const box = this.humanBoxSeats.indexOf(seatIdx)
      if (box >= 0) {
        // One of the human's hands: dealt where it sits, like any seat.
        const card = this.drawCard()
        humanBoxCards[box].push(card)
        allDealtCards.push(card)
        this.recorder?.recordCardDealt(box === 0 ? 'human' : `human_hand_${box + 1}`, this.fmtCard(card), hn, this.runningCount, this.getTrueCount())
      } else {
        const bot = this.seats[seatIdx]
        if (bot && bot.isActive) {
          const card = this.drawCard()
          bot.hands[0].cards.push(card)
          const botCards = botHands.get(bot.id)!
          botCards.push(card)
          allDealtCards.push(card)
          this.recorder?.recordCardDealt(`bot:${bot.name}`, this.fmtCard(card), hn, this.runningCount, this.getTrueCount())
        }
      }
    }
    // Dealer's hole card (face down — NOT counted yet)
    const dealerHoleCard = this.shoe.deal()
    this.cardsDealt++
    // Hole card is NOT added to running count until revealed
    dealerCards.push(dealerHoleCard)
    allDealtCards.push(dealerHoleCard)
    this.recorder?.recordCardDealt('dealer_hole', this.fmtCard(dealerHoleCard), hn, this.runningCount, this.getTrueCount())

    // Record BJ checks for all players after deal
    this.recorder?.recordBlackjackCheck('human', this.fmtCards(humanCards), isBlackjack(humanCards), hn)
    this.recorder?.recordBlackjackCheck('dealer', this.fmtCards(dealerCards), isBlackjack(dealerCards), hn)
    for (const seat of this.seats) {
      if (seat && seat.isActive && seat.hands[0]) {
        this.recorder?.recordBlackjackCheck(
          `bot:${seat.name}`, this.fmtCards(seat.hands[0].cards),
          isBlackjack(seat.hands[0].cards), hn,
        )
      }
    }

    return {
      humanCards,
      humanBoxCards,
      humanBoxSeats: [...this.humanBoxSeats],
      dealerUpCard,
      dealerHoleCard,
      botHands,
      reshuffled,
      allDealtCards,
    }
  }

  // ─── Play Bot Hands ──────────────────────────────────

  /**
   * Plays all bot hands in seat order (left to right).
   * Returns an array of all cards drawn by bots (for UI animation/display).
   */
  playAllBotsBefore(humanSeatIndex: number): Card[] {
    return this.playBotRange(0, humanSeatIndex)
  }

  /**
   * Plays all bot hands AFTER the human player's seat.
   */
  playAllBotsAfter(humanSeatIndex: number): Card[] {
    return this.playBotRange(humanSeatIndex + 1, MAX_SEATS)
  }

  private playBotRange(fromSeat: number, toSeat: number): Card[] {
    const drawnCards: Card[] = []
    // Bots never surrender — use rules with surrender disabled
    const botRules: CasinoRules = { ...this.casinoRules, surrenderAllowed: 'none' }

    for (let seatIdx = fromSeat; seatIdx < toSeat; seatIdx++) {
      const bot = this.seats[seatIdx]
      if (!bot || !bot.isActive || bot.hands.length === 0) continue

      // Skip if bot has blackjack
      if (bot.hands[0].cards.length === 2 && isBlackjack(bot.hands[0].cards)) {
        bot.hands[0].isStanding = true
        continue
      }

      bot.hands = playBotTurn(bot, bot.hands[0].cards.length > 0 ? this.getDealerUpCardFromSeats() : bot.hands[0].cards[0], () => this.drawCard(), botRules)
    }

    return drawnCards
  }

  private getDealerUpCardFromSeats(): Card {
    // This will be set by the caller — we need to store it
    throw new Error('Use playBotsWithDealerCard instead')
  }

  /**
   * Plays a specific bot's hand against the dealer up card.
   * @param seatIndex - The seat of the bot to play
   * @param dealerUpCard - The dealer's face-up card
   */
  playBotAtSeat(seatIndex: number, dealerUpCard: Card): void {
    const bot = this.seats[seatIndex]
    if (!bot || !bot.isActive || bot.hands.length === 0) return
    const hn = this.currentHandNumber

    // Skip if bot has blackjack
    if (bot.hands[0].cards.length === 2 && isBlackjack(bot.hands[0].cards)) {
      bot.hands[0].isStanding = true
      bot.turnLog = undefined
      this.recorder?.recordPlayerAction(
        `bot:${bot.name}`, 'blackjack', 21, this.fmtCard(dealerUpCard),
        'blackjack', true, true, hn,
      )
      return
    }

    // Save original cards BEFORE bot plays (for correct BS action recording on pairs)
    const originalCards = [...bot.hands[0].cards]
    const cardsBefore = bot.hands[0].cards.length

    // Bots never surrender — use rules with surrender disabled
    const botRules: CasinoRules = { ...this.casinoRules, surrenderAllowed: 'none' }
    // The table replays a split from this log — see BotPlayer.turnLog.
    const turnLog: BotTurnStep[] = []
    bot.hands = playBotTurn(
      bot,
      dealerUpCard,
      () => this.drawCard(),
      botRules,
      turnLog,
    )
    bot.turnLog = turnLog

    // Record bot's first action (not outcome like bust — bust is bad luck, not a decision)
    const mainHand = bot.hands[0]
    const finalValue = getHandValue(mainHand.cards).best
    let action = 'stand'
    if (bot.hands.length > 1) action = 'split'
    else if (mainHand.isDoubled) action = 'double'
    else if (mainHand.cards.length > cardsBefore) action = 'hit'

    // Compute actual BS correct action using ORIGINAL cards (before split changed them)
    // Use botRules (no surrender) so correctAction matches what bots can actually do
    const bsAction = getOptimalAction(
      originalCards, dealerUpCard, botRules,
    )
    const bsActionStr = bsAction === Action.Hit ? 'hit'
      : bsAction === Action.Stand ? 'stand'
      : bsAction === Action.Double ? 'double'
      : bsAction === Action.Split ? 'split'
      : bsAction === Action.Surrender ? 'surrender' : 'stand'

    this.recorder?.recordPlayerAction(
      `bot:${bot.name}`, action, finalValue, this.fmtCard(dealerUpCard),
      bsActionStr, action === bsActionStr, false, hn,
      // A temperament's mistake is how that bot plays, not a fault of the engine.
      bot.skillLevel === 'basic_strategy',
    )
  }

  /**
   * Plays all bots at the table in seat order.
   * @param dealerUpCard - The dealer's face-up card
   */
  playAllBots(dealerUpCard: Card): void {
    for (let seatIdx = 0; seatIdx < MAX_SEATS; seatIdx++) {
      if (seatIdx === this.humanSeatIndex) continue
      this.playBotAtSeat(seatIdx, dealerUpCard)
    }
  }

  // ─── Play Dealer Hand ────────────────────────────────

  /**
   * Plays the dealer's hand according to casino rules.
   *
   * The hole card is revealed (counted) first, then the dealer draws
   * until reaching 17+ (or soft 17 with H17 rules).
   *
   * @param dealerCards - The dealer's current cards [upCard, holeCard]
   * @param humanNeedsDealer - Whether the human still has a hand that needs the
   *   dealer to play (defaults to true; bot hands are evaluated internally)
   * @returns All dealer cards after playing
   */
  playDealerHand(dealerCards: Card[], humanNeedsDealer: boolean = true): Card[] {
    const hn = this.currentHandNumber

    // Reveal hole card — now it gets counted
    if (dealerCards.length >= 2) {
      this.runningCount += getCountValue(dealerCards[1], this.countingSystem)
      this.recorder?.recordDealerReveal(
        this.fmtCard(dealerCards[1]), hn,
        this.fmtCard(dealerCards[1]), // expectedHoleCard — same since engine tracks it
        this.runningCount,
      )
    }

    let cards = [...dealerCards]

    // The dealer only draws if at least one live player hand still needs
    // resolving. If every player (human + bots) has busted, surrendered, or
    // holds a natural blackjack, the dealer stands after revealing the hole
    // card — as in a real casino, so no extra cards are dealt or counted.
    const someoneNeedsDealer = humanNeedsDealer || this.anyBotNeedsDealer()
    if (!someoneNeedsDealer) {
      this.recorder?.recordBlackjackCheck('dealer_final', this.fmtCards(cards), isBlackjack(cards), hn)
      return cards
    }

    while (this.dealerMustHit(cards)) {
      const card = this.drawCard()
      cards = [...cards, card]
      this.recorder?.recordCardDealt('dealer_hit', this.fmtCard(card), hn, this.runningCount, this.getTrueCount())
    }

    this.recorder?.recordBlackjackCheck('dealer_final', this.fmtCards(cards), isBlackjack(cards), hn)

    return cards
  }

  /**
   * Returns true if any active bot holds a hand that still needs the dealer to
   * play — i.e. a hand that is neither busted nor a natural blackjack.
   */
  private anyBotNeedsDealer(): boolean {
    for (const seat of this.seats) {
      if (!seat || !seat.isActive) continue
      for (const hand of seat.hands) {
        if (hand.isBusted) continue
        if (isBlackjack(hand.cards)) continue
        return true
      }
    }
    return false
  }

  private dealerMustHit(cards: Card[]): boolean {
    const { best } = getHandValue(cards)
    if (best < 17) return true
    if (best > 17) return false
    // best === 17: hit only if soft 17 and H17 rule
    return this.config.dealerHitsSoft17 && isSoft(cards)
  }

  // ─── Settlement ──────────────────────────────────────

  /**
   * Settles a hand and returns the result and profit/loss.
   * @param playerCards - The player's final cards
   * @param dealerCards - The dealer's final cards
   * @param bet - The bet amount
   * @param isDoubled - Whether the hand was doubled
   * @param isSurrendered - Whether the hand was surrendered
   * @param isSplitHand - Whether this hand came from a split
   * @returns The result and profit for this hand
   */
  settleHand(
    playerCards: Card[],
    dealerCards: Card[],
    bet: number,
    _isDoubled: boolean,
    isSurrendered: boolean,
    isSplitHand: boolean = false,
  ): { result: 'win' | 'loss' | 'push' | 'blackjack' | 'surrender'; profit: number } {
    if (isSurrendered) {
      return { result: 'surrender', profit: toCents(-bet / 2) }
    }

    const playerValue = getHandValue(playerCards).best
    const dealerValue = getHandValue(dealerCards).best
    const playerHasBJ = isBlackjack(playerCards) && !isSplitHand
    const dealerHasBJ = isBlackjack(dealerCards)

    if (isBust(playerCards)) {
      return { result: 'loss', profit: -bet }
    }

    if (playerHasBJ && dealerHasBJ) {
      return { result: 'push', profit: 0 }
    }

    if (playerHasBJ) {
      // To the cent: $33 at 6:5 is 39.599999999999994 in floating point, and
      // that is what the bankroll showed.
      return { result: 'blackjack', profit: toCents(bet * this.config.blackjackPays) }
    }

    if (dealerHasBJ) {
      return { result: 'loss', profit: -bet }
    }

    if (isBust(dealerCards)) {
      return { result: 'win', profit: bet }
    }

    if (playerValue > dealerValue) {
      return { result: 'win', profit: bet }
    }

    if (playerValue < dealerValue) {
      return { result: 'loss', profit: -bet }
    }

    return { result: 'push', profit: 0 }
  }

  /**
   * Settles all bot hands against the dealer.
   * @param dealerCards - The dealer's final cards
   * @returns Array of per-bot round results
   */
  settleBotHands(dealerCards: Card[]): BotRoundResult[] {
    const results: BotRoundResult[] = []
    const hn = this.currentHandNumber
    const dealerValue = getHandValue(dealerCards).best
    const dealerHasBJ = isBlackjack(dealerCards)

    for (const seat of this.seats) {
      if (!seat || !seat.isActive) continue

      let totalProfit = 0
      for (const hand of seat.hands) {
        const { result, profit } = this.settleHand(
          hand.cards,
          dealerCards,
          hand.bet,
          hand.isDoubled,
          hand.result === 'surrender',
          hand.isSplit,
        )
        hand.result = result
        hand.profit = profit
        totalProfit += profit
        seat.bankroll += hand.bet + profit

        const playerValue = getHandValue(hand.cards).best
        const playerHasBJ = isBlackjack(hand.cards) && !hand.isSplit
        this.recorder?.recordSettlement(
          `bot:${seat.name}`, result, profit, playerValue,
          playerHasBJ, dealerValue, dealerHasBJ, hand.bet, hn,
        )
      }

      // What the round made, for a bot that presses its bet after a win.
      seat.lastRoundNet = totalProfit

      // Use the first hand for display
      const mainHand = seat.hands[0]
      let aggregateResult = mainHand.result || 'loss'

      // For split hands, determine aggregate result from total profit
      if (seat.hands.length > 1) {
        if (totalProfit > 0) aggregateResult = 'win'
        else if (totalProfit < 0) aggregateResult = 'loss'
        else aggregateResult = 'push'
      }

      results.push({
        id: seat.id,
        name: seat.name,
        cards: mainHand.cards,
        handValue: getHandValue(mainHand.cards).best,
        result: aggregateResult,
        profit: totalProfit,
      })
    }

    return results
  }

  // ─── Human Bankroll ──────────────────────────────────

  /**
   * Updates the human player's bankroll after a hand.
   * Also updates peak and drawdown tracking.
   * @param profit - The profit/loss from the hand
   */
  updateHumanBankroll(profit: number): void {
    this.humanBankroll += profit
    this.trackPeakAndDrawdown(this.humanBankroll)
  }

  /**
   * Books a side bet settled while the hand is still open (insurance).
   *
   * The main bets are out of the bankroll at that moment and nothing about
   * them is decided. Measured on the bare bankroll they counted as lost, and
   * every insurance offer — declined ones too — put the open bet into the
   * worst drawdown. Peak and drawdown are taken with the open bets added back.
   *
   * @param net - The side bet's net result
   * @param openWager - The total of the bets still on the open hand
   */
  settleSideBet(net: number, openWager: number): void {
    this.humanBankroll += net
    this.trackPeakAndDrawdown(this.humanBankroll + openWager)
  }

  /** Moves peak and worst drawdown to a settled bankroll figure. */
  private trackPeakAndDrawdown(settled: number): void {
    if (settled > this.peakBankroll) {
      this.peakBankroll = settled
    }
    const drawdown = this.peakBankroll - settled
    if (drawdown > this.worstDrawdown) {
      this.worstDrawdown = drawdown
    }
  }

  /**
   * Deducts the bet from the human player's bankroll.
   * @param bet - The bet amount to deduct
   */
  deductHumanBet(bet: number): void {
    this.humanBankroll -= bet
  }

  /**
   * Hands a wager back unplayed.
   *
   * For a session that ends with a hand still open: the bets on it were taken
   * out of the bankroll when they were placed and nothing has been decided,
   * so the honest final figure is the one from before the hand. Not routed
   * through `updateHumanBankroll` — this is not a result, and must not move
   * the peak or the drawdown.
   *
   * @param amount - The total of the bets on the open hand
   */
  returnHumanWager(amount: number): void {
    this.humanBankroll += amount
  }

  // ─── Hand Record ─────────────────────────────────────

  /**
   * Records a completed hand for the human player.
   * @param record - The complete hand record
   */
  recordHand(record: PlayerHandRecord): void {
    this.handHistory.push(record)
  }

  // ─── Session Scoring ─────────────────────────────────

  /**
   * Calculates the complete session result with accuracy scores and grade.
   * @param startTime - Session start timestamp
   * @param endTime - Session end timestamp
   * @returns Complete session result
   */
  calculateSessionResult(startTime: number, endTime: number): CasinoSessionResult {
    const hands = this.handHistory

    // Bet accuracy
    const betDecisions = hands.filter(h => h.playerBet > 0)
    const correctBets = betDecisions.filter(h => h.betCorrect).length
    const betAccuracy = betDecisions.length > 0
      ? (correctBets / betDecisions.length) * 100
      : 100

    // Overbet/underbet averages
    let totalOverbet = 0
    let overbetCount = 0
    let totalUnderbet = 0
    let underbetCount = 0
    for (const h of betDecisions) {
      if (h.betError > 0) {
        totalOverbet += h.betError
        overbetCount++
      } else if (h.betError < 0) {
        totalUnderbet += Math.abs(h.betError)
        underbetCount++
      }
    }

    // Play accuracy
    const allDecisions = hands.flatMap(h => h.decisions)
    const correctDecisions = allDecisions.filter(d => d.isCorrect).length
    const playAccuracy = allDecisions.length > 0
      ? (correctDecisions / allDecisions.length) * 100
      : 100

    // Count accuracy
    const countChecks = hands.filter(h => h.countChecked)
    const correctRC = countChecks.filter(h => h.rcCorrect).length
    const correctTC = countChecks.filter(h => h.tcCorrect).length
    const avgRCError = countChecks.length > 0
      ? countChecks.reduce((sum, h) => sum + (h.rcError ?? 0), 0) / countChecks.length
      : 0
    const avgTCError = countChecks.length > 0
      ? countChecks.reduce((sum, h) => sum + (h.tcError ?? 0), 0) / countChecks.length
      : 0
    const countAccuracy = countChecks.length > 0
      ? ((correctRC + correctTC) / (countChecks.length * 2)) * 100
      : 100

    // Deviation accuracy
    const deviationHands = hands.filter(h => h.wasDeviationSituation)
    const correctDevs = deviationHands.filter(h => h.playerFollowedDeviation).length
    const deviationAccuracy = deviationHands.length > 0
      ? (correctDevs / deviationHands.length) * 100
      : 100
    const missedDeviations = deviationHands
      .filter(h => !h.playerFollowedDeviation)
      .map(h => h.deviationName || 'Unknown')

    // Insurance accuracy
    const insuranceHands = hands.filter(h => h.insuranceOffered)
    const correctInsurance = insuranceHands.filter(h => h.correctInsuranceDecision).length
    const insuranceAccuracy = insuranceHands.length > 0
      ? (correctInsurance / insuranceHands.length) * 100
      : 100

    // Overall score — weight only the components that actually have data, then
    // renormalize. An absent component (counting turned off, or no deviation
    // situations this session) must NOT be scored as a phantom 100%, which
    // would inflate the grade and hand out top achievements for nothing.
    //
    // In basic play, betting and deviations are not merely absent — they are
    // not part of the game being graded. A flat bettor without a count would
    // otherwise be marked against a spread they were never asked to follow.
    const basic = this.isBasicPlay()
    const scoreParts: Array<{ value: number; weight: number }> = [
      { value: betAccuracy, weight: !basic && betDecisions.length > 0 ? 0.25 : 0 },
      { value: playAccuracy, weight: allDecisions.length > 0 ? 0.40 : 0 },
      { value: countAccuracy, weight: countChecks.length > 0 ? 0.25 : 0 },
      { value: deviationAccuracy, weight: !basic && deviationHands.length > 0 ? 0.10 : 0 },
    ]
    const totalWeight = scoreParts.reduce((sum, p) => sum + p.weight, 0)
    const overallScore = totalWeight > 0
      ? scoreParts.reduce((sum, p) => sum + p.value * p.weight, 0) / totalWeight
      : 0

    // Grade
    const { grade, gradeColor } = this.calculateGrade(overallScore)

    // Bankroll stats
    const netProfit = this.humanBankroll - this.config.startingBankroll

    return {
      config: this.config,
      hands,

      startTime,
      endTime,
      durationSeconds: Math.round((endTime - startTime) / 1000),

      startingBankroll: this.config.startingBankroll,
      finalBankroll: this.humanBankroll,
      netProfit,
      peakBankroll: this.peakBankroll,
      worstDrawdown: this.worstDrawdown,

      betAccuracy,
      playAccuracy,
      countAccuracy,
      deviationAccuracy,
      insuranceAccuracy,
      overallScore,

      totalCountChecks: countChecks.length,
      correctRCChecks: correctRC,
      correctTCChecks: correctTC,
      avgRCError,
      avgTCError,

      totalPlayDecisions: allDecisions.length,
      correctPlayDecisions: correctDecisions,
      totalDeviationSituations: deviationHands.length,
      correctDeviations: correctDevs,
      missedDeviations,

      totalBetDecisions: betDecisions.length,
      correctBetDecisions: correctBets,
      avgOverbetAmount: overbetCount > 0 ? totalOverbet / overbetCount : 0,
      avgUnderbetAmount: underbetCount > 0 ? totalUnderbet / underbetCount : 0,

      totalInsuranceOffers: insuranceHands.length,
      correctInsuranceDecisions: correctInsurance,

      grade,
      gradeColor,
    }
  }

  private calculateGrade(score: number): { grade: string; gradeColor: string } {
    // One table for the stored grade and the summary's (`session-scores.ts`).
    const { letter, color } = gradeForScore(score)
    return { grade: letter, gradeColor: color }
  }

  // ─── Deviation Detection ─────────────────────────────

  /**
   * Checks if the current hand situation is a deviation situation.
   * @param playerCards - The player's cards
   * @param dealerUpCard - The dealer's face-up card
   * @param trueCount - The current true count
   * @returns Deviation info if applicable, null otherwise
   */
  checkDeviation(
    playerCards: Card[],
    dealerUpCard: Card,
    trueCount: number,
  ): { name: string; correctAction: Action } | null {
    if (this.isBasicPlay()) return null
    const canSurrender = this.config.surrenderAllowed && playerCards.length === 2
    const bsAction = getOptimalAction(playerCards, dealerUpCard, this.rulesFor(canSurrender))
    const playDeviations = this.playDeviationsFor(bsAction, canSurrender)

    // Check all matching deviations (I18 first, then Fab4)
    for (const dev of playDeviations) {
      const matching = findMatchingDeviation(playerCards, dealerUpCard, [dev])
      if (!matching) continue

      const action = trueCount >= dev.trueCountThreshold
        ? dev.actionAbove
        : dev.actionBelow

      if (action !== bsAction) {
        return { name: dev.name, correctAction: action }
      }
    }

    return null
  }

  // ─── Count Check Logic ───────────────────────────────

  /**
   * Determines if a count check should happen on this hand.
   * @param handNumber - The current hand number
   * @returns true if a count check should be performed
   */
  shouldCheckCount(handNumber: number): boolean {
    if (this.isBasicPlay()) return false
    switch (this.config.countCheckFrequency) {
      case 'every': return true
      case 'every5': return handNumber % 5 === 0
      case 'every10': return handNumber % 10 === 0
      case 'never': return false
    }
  }

  /**
   * Validates a player's count input.
   * RC is exact match. TC allows ±0.5 tolerance — around the exact figure, or
   * around the one the taught method gives: the theory says to judge the
   * decks left in halves, and late in a shoe at a high count that lands a
   * whole point from the exact division (RC +9, 1.74 decks: 5 exactly, 6 by
   * 1.5 decks). An answer worked out as taught is not marked wrong.
   */
  validateCountInput(
    playerRC: number,
    playerTC: number,
  ): { rcCorrect: boolean; tcCorrect: boolean; rcError: number; tcError: number } {
    const actualRC = this.runningCount
    const actualTC = this.getTrueCount()

    const rcError = Math.abs(playerRC - actualRC)
    const remaining = this.getRemainingDecks()
    const halves = Math.max(0.5, Math.round(remaining * 2) / 2)
    const taughtTC = remaining < 0.25 ? actualTC : calculateTrueCount(actualRC, halves)
    const tcError = Math.min(Math.abs(playerTC - actualTC), Math.abs(playerTC - taughtTC))

    return {
      rcCorrect: rcError === 0,
      tcCorrect: tcError <= 0.5,
      rcError,
      tcError,
    }
  }
}
