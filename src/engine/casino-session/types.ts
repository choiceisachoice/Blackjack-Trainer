import type { Card } from '../shoe/types'
import type { CountingSystemId } from '../counting/types'

// ─── Session Configuration ─────────────────────────────

/** Configuration for a casino session training run. */
export interface CasinoSessionConfig {
  /**
   * The session's target: a hand count, a time, or none (`unlimited` — the
   * player cashes out when they like). Reaching a target asks before the next
   * bet; it never cuts a hand short.
   */
  sessionMode: 'hands' | 'time' | 'unlimited'
  /** Target number of hands to play (used when sessionMode = 'hands'). */
  targetHands: number
  /** Target session duration in minutes (used when sessionMode = 'time'). */
  targetMinutes: number

  /** Number of bot players at the table (0–5). */
  numBots: number
  /** Seat index (0-based) where the human player sits. Bots fill other seats. */
  playerSeatIndex: number
  /**
   * Whether the player may play several hands. With it on, every seat no bot
   * sits in can be opened as a hand of the player's. Optional so a config
   * saved before the field existed loads as one hand.
   */
  multiHand?: boolean

  /** Starting bankroll for the human player. */
  startingBankroll: number
  /** Table minimum bet. */
  minBet: number
  /** Table maximum bet. */
  maxBet: number

  /** Number of decks in the shoe (2, 6, or 8). */
  numDecks: number
  /** Whether the dealer hits on soft 17 (true = H17, false = S17). */
  dealerHitsSoft17: boolean
  /** Whether doubling after a split is allowed. */
  doubleAfterSplit: boolean
  /** Whether late surrender is allowed. */
  surrenderAllowed: boolean
  /** Blackjack payout multiplier (1.5 for 3:2, 1.2 for 6:5). */
  blackjackPays: number
  /** Shoe penetration before reshuffle (0.65–0.85). */
  penetration: number
  /** Maximum number of hands a player can hold after splitting. */
  maxSplitHands: number

  /**
   * How the session is played and graded.
   *
   * `'counting'` is the trainer as it always was: the count is tracked, bets are
   * graded against the spread, deviations apply, and the player is quizzed on
   * RC/TC. `'basic'` is Blackjack without any of that — no count prompts, no
   * deviations, no bet sizing — graded on basic strategy alone. Optional so a
   * config saved before the field existed still loads as a counting session.
   */
  playStyle?: 'counting' | 'basic'

  /** Whether to show feedback after every hand. */
  trainingMode: boolean
  /** How often the player is asked to input their running/true count. */
  countCheckFrequency: 'every' | 'every5' | 'every10' | 'never'
  /** Whether to show deviation hints after a hand with a deviation situation. */
  showDeviationHints: boolean

  /** The card counting system to use. */
  countingSystem: CountingSystemId

  /** Whether to play casino ambient sound during the session. */
  casinoAmbience: boolean

  /**
   * This table is the free trial: a fixed setup an account without Pro may
   * play a limited number of hands at. The engine does nothing with it — it
   * is a label that travels with the table, into the saved copy and the
   * session's record, so both can be told apart from a Pro table.
   */
  trial?: boolean
}

// ─── Bot Player ────────────────────────────────────────

/** Skill level for a bot player. */
export type BotSkillLevel = 'basic_strategy' | 'timid' | 'gambler' | 'never_bust'

/** Betting pattern for a bot player. */
export type BotBettingPattern = 'flat' | 'minimum' | 'press'

/** A computer-controlled player at the table. */
export interface BotPlayer {
  /** Unique identifier (e.g. "bot-0", "bot-1"). */
  id: string
  /** Display name for the bot. */
  name: string
  /** Seat index at the table (0–5). */
  seatIndex: number
  /** Current bankroll. */
  bankroll: number
  /** Current bet for this round. */
  currentBet: number
  /** Current hand(s) for this round (multiple after splits). */
  hands: BotHand[]
  /** Whether the bot is actively playing. */
  isActive: boolean

  /**
   * The bot's kind of player. Every bot plays by the book since 9 Dec 2026
   * (see `botAction`); the other values remain so older saved tables load.
   */
  skillLevel: BotSkillLevel
  /** How the bot sizes its bets from round to round (see `nextBotBet`). */
  bettingPattern: BotBettingPattern
  /** What the last round made or cost, for a bot that presses after a win. */
  lastRoundNet?: number
  /** How many wins in a row a pressing bot has let ride (0–3). */
  pressLevel?: number
  /** The flat bet amount the bot uses every hand. */
  flatBetAmount: number
  /**
   * How the last turn unfolded, step by step — written by `playBotTurn`.
   * The table replays a split from this rather than from the final hands,
   * because the final hands cannot say *when* a re-split happened: a third
   * hand must not be on the table before the card that caused it.
   */
  turnLog?: BotTurnStep[]
}

/** One hand as it lay on the table at a moment of a bot's turn. */
export interface BotTurnHandView {
  /** Stable for the whole turn, so a re-split inserts a hand rather than relabelling one. */
  id: number
  cards: Card[]
}

/**
 * One moment of a bot's turn, with the table as it looked right after it.
 *
 * - `start` — the hand as dealt, before any decision
 * - `split` — a pair was separated; `hand` keeps the first card, a new hand after it the second
 * - `card` — a split hand received its second card (dealt, not a decision)
 * - `hit` / `double` — a decision that drew a card
 * - `stand` — `auto` when no decision was made (split aces)
 * - `bust` / `twentyone` — the hand ended on its own
 */
export interface BotTurnStep {
  kind: 'start' | 'split' | 'card' | 'hit' | 'double' | 'stand' | 'bust' | 'twentyone'
  /** Index of the hand the step happened to, in `hands`. */
  hand: number
  auto?: boolean
  hands: BotTurnHandView[]
}

/** A single hand belonging to a bot player. */
export interface BotHand {
  /** Cards in this hand. */
  cards: Card[]
  /** Bet amount for this hand. */
  bet: number
  /** Whether the bot doubled down. */
  isDoubled: boolean
  /** Whether this hand resulted from a split. */
  isSplit: boolean
  /** Whether this hand has busted. */
  isBusted: boolean
  /** Whether the bot is standing. */
  isStanding: boolean
  /** Result after settlement. */
  result?: 'win' | 'loss' | 'push' | 'blackjack' | 'surrender'
  /** Profit/loss for this hand. */
  profit?: number
}

// ─── Play Decision ─────────────────────────────────────

/** A single play decision made during a hand. */
export interface PlayDecision {
  /** The action taken by the player. */
  action: string
  /** The correct action according to strategy. */
  correctAction: string
  /** Whether the player's action was correct. */
  isCorrect: boolean
  /** The card received after a hit or double (if applicable). */
  cardReceived?: Card
  /** The hand value after this decision. */
  handValueAfter: number
  /**
   * Which of the player's hands it was made on, as they lie at the
   * settlement (0 for the first; a split or a second box adds more).
   * Optional: decisions recorded before the field existed have none.
   */
  handIndex?: number
  /**
   * The true count the decision was graded at. Only at a counting table — in
   * basic play there is no count, and nothing is stored.
   */
  trueCount?: number
  /**
   * The basic-strategy play here, stored only when the count overrode it:
   * `correctAction` is then the index play and this is what the chart says.
   */
  basicAction?: string
  /** The index play that applied (e.g. "16 vs 10"), with `basicAction`. */
  deviationName?: string
}

// ─── Human Player Hand Record ──────────────────────────

/**
 * The most hands one player may take at the table: every seat of it. What a
 * player can actually open is fewer — the seats no bot sits in.
 */
export const MAX_PLAYER_HANDS = 6

/** Complete record of a single hand played by the human player. */
export interface PlayerHandRecord {
  /** Sequential hand number within the session. */
  handNumber: number

  // Pre-Deal count state
  /** True count at the time the bet was placed. */
  trueCountAtBet: number
  /** Running count at the time the bet was placed. */
  runningCountAtBet: number
  /** Remaining decks at the time the bet was placed. */
  remainingDecks: number
  /** The bet the player placed. */
  playerBet: number
  /**
   * The bet on each of the player's boxes, when several were played. `playerBet`
   * is their rounded average — the figure the round is graded on, and one the
   * player never put down when the boxes carried different bets. Absent on
   * records written before this existed.
   */
  playerBets?: number[]
  /** For each of `playerBets`: whether it was the bet the count asked for. */
  playerBetsCorrect?: boolean[]
  /** For each of `playerHands`: the box it belongs to (a split adds hands to one box). */
  playerHandBoxes?: number[]
  /** The correct bet based on the true count. */
  correctBet: number
  /** Whether the player's bet was correct (within tolerance). */
  betCorrect: boolean
  /** The difference between the player's bet and the correct bet. */
  betError: number

  // Cards
  /** Cards dealt to the player. */
  playerCards: Card[]
  /**
   * Every hand of the player's as it lay at the settlement — one, or several
   * after a split or with more than one box. `playerCards` holds only the
   * first. Optional: records from before the field existed have none.
   */
  playerHands?: Card[][]
  /** The dealer's face-up card. */
  dealerUpCard: Card
  /** The dealer's face-down card. */
  dealerHoleCard: Card
  /** All dealer cards after the dealer plays. */
  dealerFinalCards: Card[]

  // Play Decisions
  /** All decisions made during the hand (hit, stand, double, etc.). */
  decisions: PlayDecision[]

  /** The first action taken by the player. */
  firstAction: string
  /** The correct first action. */
  correctFirstAction: string
  /** Whether the first action was correct. */
  firstActionCorrect: boolean

  // Deviation
  /** Whether this hand was a deviation situation. */
  wasDeviationSituation: boolean
  /** Name of the deviation (e.g. "I18 #2: 16 vs 10"). */
  deviationName?: string
  /** The correct deviation action. */
  deviationCorrectAction?: string
  /** Whether the player followed the deviation. */
  playerFollowedDeviation?: boolean

  // Insurance
  /** Whether insurance was offered this hand. */
  insuranceOffered: boolean
  /** Whether the player took insurance. */
  playerTookInsurance?: boolean
  /** Whether the insurance decision was correct. */
  correctInsuranceDecision?: boolean
  /** True count when insurance was offered. */
  trueCountAtInsurance?: number

  // Count Check
  /** Whether the player's count was checked after this hand. */
  countChecked: boolean
  /** The running count entered by the player. */
  playerRC?: number
  /** The actual running count. */
  actualRC: number
  /** The true count entered by the player. */
  playerTC?: number
  /** The actual true count. */
  actualTC: number
  /** Whether the player's running count was correct. */
  rcCorrect?: boolean
  /** Whether the player's true count was correct. */
  tcCorrect?: boolean
  /** Absolute error in running count. */
  rcError?: number
  /** Absolute error in true count. */
  tcError?: number

  // Outcome
  /** The player's final hand value. */
  playerHandValue: number
  /** The dealer's final hand value. */
  dealerHandValue: number
  /** The result of the hand. */
  result: 'win' | 'loss' | 'push' | 'blackjack' | 'surrender'
  /** Profit/loss for this hand. */
  profit: number
  /** Player bankroll after this hand. */
  bankrollAfter: number

  // Bot context
  /** Summary of bot results for this round. */
  botResults: BotRoundResult[]
}

/** Summary of a bot's result in a single round. */
export interface BotRoundResult {
  /** Bot's unique identifier. */
  id: string
  /** Bot's display name. */
  name: string
  /** Cards in the bot's hand. */
  cards: Card[]
  /** The bot's final hand value. */
  handValue: number
  /** The result of the hand. */
  result: string
  /** Profit/loss for the bot. */
  profit: number
}

// ─── Session Result ────────────────────────────────────

/** Complete result of a casino session training run. */
export interface CasinoSessionResult {
  /** The configuration used for this session. */
  config: CasinoSessionConfig
  /** Record of every hand played. */
  hands: PlayerHandRecord[]

  // Timing
  /** Session start timestamp (ms). */
  startTime: number
  /** Session end timestamp (ms). */
  endTime: number
  /** Session duration in seconds. */
  durationSeconds: number

  // Bankroll
  /** Starting bankroll. */
  startingBankroll: number
  /** Bankroll at session end. */
  finalBankroll: number
  /** Net profit/loss. */
  netProfit: number
  /** Highest bankroll reached. */
  peakBankroll: number
  /** Worst drawdown from peak. */
  worstDrawdown: number

  // Accuracy Scores (0–100)
  //
  // Each reads 100 for a category the session gave nothing to grade (no
  // count check, no deviation spot, no insurance offer). Kept that way for the
  // records already stored and for the achievement checks, which test the
  // category's count first. For display, `sessionScores` says "no data" as
  // null instead.
  /** Betting accuracy score. */
  betAccuracy: number
  /** Play accuracy score. */
  playAccuracy: number
  /** Count accuracy score. */
  countAccuracy: number
  /** Deviation accuracy score. */
  deviationAccuracy: number
  /** Insurance accuracy score. */
  insuranceAccuracy: number
  /** Weighted overall score. */
  overallScore: number

  // Detailed Counting Stats
  /** Total number of count checks. */
  totalCountChecks: number
  /** Number of correct running count checks. */
  correctRCChecks: number
  /** Number of correct true count checks. */
  correctTCChecks: number
  /** Average absolute error in running count. */
  avgRCError: number
  /** Average absolute error in true count. */
  avgTCError: number

  // Detailed Play Stats
  /** Total play decisions made. */
  totalPlayDecisions: number
  /** Number of correct play decisions. */
  correctPlayDecisions: number
  /** Total deviation situations encountered. */
  totalDeviationSituations: number
  /** Number of deviations played correctly. */
  correctDeviations: number
  /** Names of deviations the player missed. */
  missedDeviations: string[]

  // Detailed Bet Stats
  /** Total betting decisions made. */
  totalBetDecisions: number
  /** Number of correct betting decisions. */
  correctBetDecisions: number
  /** Average overbet amount (when betting too much). */
  avgOverbetAmount: number
  /** Average underbet amount (when betting too little). */
  avgUnderbetAmount: number

  // Insurance
  /** Total times insurance was offered. */
  totalInsuranceOffers: number
  /** Number of correct insurance decisions. */
  correctInsuranceDecisions: number

  // Grade
  /** Letter grade (A+, A, B+, B, C, D, F). */
  grade: string
  /** CSS color for the grade. */
  gradeColor: string
}

// ─── Deal Result ───────────────────────────────────────

/** Result of dealing a new round to all players. */
export interface DealResult {
  /** The human player's two cards — the first hand, when they play several. */
  humanCards: Card[]
  /** Every hand the human was dealt this round, in deal order; one entry per hand. */
  humanBoxCards: Card[][]
  /** The seat each of those hands lies on, left to right — same order and length. */
  humanBoxSeats: number[]
  /** The dealer's face-up card. */
  dealerUpCard: Card
  /** The dealer's face-down (hole) card. */
  dealerHoleCard: Card
  /** Map of bot ID to their two dealt cards. */
  botHands: Map<string, Card[]>
  /** Whether the shoe was reshuffled before this deal. */
  reshuffled: boolean
  /** All cards dealt in order (for counting verification). */
  allDealtCards: Card[]
}
