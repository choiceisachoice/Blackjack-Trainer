import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import { Action } from '../../engine/rules/types'
import { casinoAmbient } from '../../services/casino-ambient'
import type { CasinoSessionConfig, CasinoSessionResult } from '../../engine/casino-session/types'
import type { SessionRecorder } from '../../services/session-recorder'
import { useAppStore, DEALING_SPEED_LABEL, DEALING_SPEEDS } from '../../store/app-store'
import { useGameLoop, type LiveTable, type TableHouse } from './useGameLoop'
import { isTrialTable } from './trial-table'
import { useIsPro } from '../../store/entitlement-store'
import { useCasinoTrialStore, selectTrialLeft, useTrialLeft } from '../../store/casino-trial-store'
import { MAX_PLAYER_HANDS } from '../../engine/casino-session/types'
import { CasinoTable } from './CasinoTable'
import { ActionButtons, InsurancePrompt } from './ActionButtons'
import { SettlementReceipt } from './SettlementReceipt'
import { settlementReceipt } from './settlement-receipt'
import { turnOptions, useAutoStand } from './table-turn'
import { BettingControls } from './BettingControls'
import { formatDollar, formatTime, BET_SECONDS, DECISION_SECONDS, STACKED_STATUS_CLASS, withoutKeyHint, withoutKeyHintOnTouch } from './helpers'
import { ProgressBar, Input } from '../common/ui'
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react'
import { useFocusTrap } from '../common/use-focus-trap'
import { LiveStatus } from '../common/LiveStatus'
import { modalOpen } from '../common/modal-open'
import { useCompactTable } from '../../hooks/useCompactTable'
import { useLiveSessionStore } from '../../store/live-session-store'
import { HandReview, ReviewNext } from './HandReview'
import { reviewSide, useReviewPlacement, useSheetRoom, useSideDock } from './review-placement'
import { handVerdict, reviewHand } from './hand-review-model'
import { activeLocale } from '../../i18n'
import { realMinus } from '../../utils/real-minus'

interface CasinoSessionGameProps {
  config: CasinoSessionConfig
  recorder: SessionRecorder | null
  soundEnabled: boolean
  onSessionEnd: (result: CasinoSessionResult) => void
  /**
   * The session is still mounted but not on screen — the player navigated to
   * another mode.
   *
   * Staying mounted is what lets them come back to the same hand. It also means
   * the clock would keep running behind their back, and a time-limited session
   * could expire while they read the Learn page. So being backgrounded pauses.
   *
   * Coming back deliberately does NOT auto-resume: the pause overlay is already
   * on screen and unpausing is one click. Resuming for them would restart
   * animations mid-flight for someone who is not looking yet.
   */
  backgrounded?: boolean
  /**
   * Throw this session away and go back to the configuration screen.
   *
   * Offered only on return from another mode, next to continuing. Someone who
   * has been away may well want a clean shoe, and the alternative — "Quit
   * Session" — is not the same thing: that ends the session and books it into
   * the statistics as a completed one.
   */
  onRestart?: () => void
  /**
   * The id this table is saved and recorded under, and the saved copy it
   * continues from when it was picked up again. Without it the table is not
   * saved at all — which is how the tests that are not about saving run it.
   */
  live?: LiveTable
}

export function CasinoSessionGame({ config, recorder, soundEnabled, onSessionEnd, backgrounded = false, onRestart, live }: CasinoSessionGameProps) {
  const { t } = useTranslation()
  /*
    The free trial at this table (`casino-trial.ts`): every settled hand is
    counted against the account's ten, and the table closes when the player
    leaves the last of them. Read from the store at the moment it matters, not
    from a render: the count also moves when another device plays.
  */
  const trialActive = isTrialTable(config, useIsPro())
  const trialLeft = useTrialLeft()
  const house = useMemo<TableHouse | undefined>(() => (trialActive
    ? {
      onHandSettled: () => useCasinoTrialStore.getState().countHand(),
      isClosed: () => selectTrialLeft(useCasinoTrialStore.getState()) === 0,
    }
    : undefined), [trialActive])
  const {
    state,
    actions,
    seatLayout,
    shoeProgress,
    cardsRemaining,
    cardsDealt,
    discardCount,
    totalCards,
    bankroll,
    openWager,
    handNum,
    handHistory,
    initSession,
  } = useGameLoop(config, recorder, onSessionEnd, live, house)

  const targetHands = config.sessionMode === 'hands' ? config.targetHands : undefined

  // Init session on mount
  useEffect(() => {
    initSession()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /**
   * Freeze the session while it is off screen.
   *
   * One direction only. Backgrounding pauses; returning does not resume,
   * because the player may have paused deliberately before leaving and
   * un-pausing for them would discard that decision. The overlay is already up
   * and resuming is one click.
   */
  useEffect(() => {
    if (backgrounded) actions.setPaused(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backgrounded])

  /**
   * Whether the player has just come back from another mode.
   *
   * Drives a different pause panel: returning is not the same situation as
   * pausing on purpose. Someone who paused deliberately wants Resume and Quit.
   * Someone returning after ten minutes elsewhere first needs to be told the
   * session is still here — and given the choice they would otherwise take by
   * quitting and re-entering: start fresh.
   */
  const [justReturned, setJustReturned] = useState(false)
  const wasBackgrounded = useRef(false)
  useEffect(() => {
    if (backgrounded) wasBackgrounded.current = true
    else if (wasBackgrounded.current) {
      wasBackgrounded.current = false
      setJustReturned(true)
    }
  }, [backgrounded])

  /*
    A trial table waiting for a bet with no hands left to bet on: the count
    was used up somewhere else (another device, another tab) while this table
    stood here. It is cashed out, like any table whose session is over.
  */
  useEffect(() => {
    if (trialActive && trialLeft === 0 && state.gameStep === 'betting' && !state.closedElsewhere) actions.quitSession()
  }, [trialActive, trialLeft, state.gameStep, state.closedElsewhere, actions])

  const continueSession = () => { setJustReturned(false); actions.setPaused(false) }
  const restartSession = () => { setJustReturned(false); actions.discardSession(); onRestart?.() }

  // The table cashed out in another tab: one sentence and one button, and the keyboard stays with them.
  const closedRef = useRef<HTMLDivElement>(null)
  useFocusTrap(closedRef, Boolean(state.closedElsewhere))

  // Dealing speed (live, persisted)
  // A phone, either way up: smaller chips, and less in the status bar.
  const compact = useCompactTable()
  // "(Enter)" names a key; on a touch screen there is none.
  const keyed = withoutKeyHintOnTouch
  /*
    Where the session stands. The bets leave the bankroll when they are placed,
    and the bar took the bankroll for the result: every hand opened with
    "Session: -$25" in red and a winner jumped from there to green. What lies
    on the felt is not lost — it counts until the hand is settled.
  */
  const sessionNet = bankroll + openWager - config.startingBankroll
  const dealingSpeed = useAppStore(s => s.dealingSpeed)
  const setDealingSpeed = useAppStore(s => s.setDealingSpeed)
  const setMode = useAppStore(s => s.setMode)
  const toggleSound = useAppStore(s => s.toggleSound)
  const requestLeave = useLiveSessionStore(s => s.requestLeave)

  // Volume slider state (synced from singleton)
  const [ambientVolume, setAmbientVolume] = useState(() => casinoAmbient.volume)

  // Ambient sound — respects config.casinoAmbience + soundEnabled + pause
  useEffect(() => {
    const shouldPlay = soundEnabled && config.casinoAmbience
    if (shouldPlay) {
      casinoAmbient.start()
      // Reduce volume to 30% when paused
      if (state.isPaused) {
        casinoAmbient.volume = ambientVolume * 0.3
      } else {
        casinoAmbient.volume = ambientVolume
      }
    } else {
      casinoAmbient.stop()
    }
    return () => { casinoAmbient.stop() }
  }, [soundEnabled, config.casinoAmbience, state.isPaused, ambientVolume])

  // No time-limit effect any more. Reaching the minutes used to quit right
  // there — mid-hand, count up, shoe young — and drop the player on the
  // summary. Now the target only asks (see `state.limitReached` below): a notice
  // while the hand is played out, then cash out or keep playing.
  const endPromptOpen = state.limitReached !== null && state.gameStep === 'betting' && !state.isPaused && !state.closedElsewhere
  // Cash-out between hands only: a hand in play has money on it that is not
  // settled yet, and the summary would book it as lost or ignore it.
  const canCashOut = state.gameStep === 'betting'

  // Auto-stand at 21 — only for a hand that would otherwise wait for a click.
  useAutoStand(state, actions.handleAction)

  /*
   * The betting clock. It runs while the table is waiting for a bet and
   * nothing is in the way — not while paused, not behind the end-of-session
   * question, not during the shuffle notice. At zero the table deals with
   * whatever is placed (or the last bet, or the minimum): the same thing
   * Enter does. It only ever deals one round on its own — the player's turn
   * waits for the player.
   */
  const clockRuns = state.gameStep === 'betting' && !state.isPaused && !endPromptOpen && !state.showReshuffle && !state.closedElsewhere
  const [betSeconds, setBetSeconds] = useState(BET_SECONDS)
  const roundKey = state.gameStep === 'betting' ? handNum : -1
  const [clockRound, setClockRound] = useState(roundKey)
  if (clockRound !== roundKey) {
    // A new betting round: the clock starts over (reset during render, the
    // documented alternative to an effect that would run a frame late).
    setClockRound(roundKey)
    setBetSeconds(BET_SECONDS)
  }
  useEffect(() => {
    if (!clockRuns) return
    const id = window.setInterval(() => setBetSeconds(s => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(id)
  }, [clockRuns])
  useEffect(() => {
    if (clockRuns && betSeconds === 0) actions.confirmBet()
  }, [clockRuns, betSeconds, actions])

  /*
   * The decision clock. A hand that is the player's to play has 30 seconds;
   * when they run out it stands, as at an online table. Every decision gets
   * its own 30 seconds: the clock starts over when play moves to another hand
   * and when the hand in play takes a card. It does not run while paused.
   */
  const deciding = state.gameStep === 'human_playing' && !state.isPaused
  const decisionKey = state.gameStep === 'human_playing'
    ? `${handNum}:${state.activeHandIndex}:${state.humanHands[state.activeHandIndex]?.length ?? 0}:${state.humanHands.length}`
    : ''
  const [decisionSeconds, setDecisionSeconds] = useState(DECISION_SECONDS)
  const [decisionFor, setDecisionFor] = useState(decisionKey)
  if (decisionFor !== decisionKey) {
    setDecisionFor(decisionKey)
    setDecisionSeconds(DECISION_SECONDS)
  }
  useEffect(() => {
    if (!deciding) return
    const id = window.setInterval(() => setDecisionSeconds(s => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(id)
  }, [deciding, decisionKey])
  useEffect(() => {
    if (deciding && decisionSeconds === 0) actions.handleAction(Action.Stand, true)
  }, [deciding, decisionSeconds, actions])

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // A held key is one decision, not thirty. Auto-repeat on Enter walked
      // settlement → review → betting → deal at the minimum bet on its own,
      // and on H it drew card after card.
      if (e.repeat || modalOpen()) return
      if (state.isPaused) {
        if (e.key === 'Escape') actions.setPaused(false)
        return
      }

      if (e.key === 'Escape') {
        actions.setPaused(true)
        return
      }

      if (state.gameStep === 'human_playing') {
        if (e.key === 'h' || e.key === 'H') actions.handleAction(Action.Hit)
        else if (e.key === 's' || e.key === 'S') actions.handleAction(Action.Stand)
        else if (e.key === 'd' || e.key === 'D') actions.handleAction(Action.Double)
        else if (e.key === 'p' || e.key === 'P') actions.handleAction(Action.Split)
        else if (e.key === 'r' || e.key === 'R') actions.handleAction(Action.Surrender)
      }

      if (state.gameStep === 'insurance') {
        if (e.key === 'y' || e.key === 'Y') actions.handleInsurance(true)
        else if (e.key === 'n' || e.key === 'N') actions.handleInsurance(false)
      }

      if (state.gameStep === 'betting' && e.key === 'Enter') {
        actions.confirmBet()
      }

      if (state.gameStep === 'count_check' && e.key === 'Enter') {
        actions.submitCount()
      }

      if ((state.gameStep === 'hand_review' || state.gameStep === 'settlement') && (e.key === 'Enter' || e.key === ' ')) {
        actions.nextHand()
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [state.gameStep, state.isPaused, actions])

  // What the hand in play offers: the buttons mirror the rules `handleAction` enforces.
  const turn = turnOptions(state, config, bankroll)
  const isDealPhase = state.gameStep === 'dealing'
  // How many hands the bankroll and the table allow, and whether they carry
  // different bets (then Deal names each of them).
  const multiHand = config.multiHand ?? false
  const maxHands = multiHand
    ? Math.max(1, Math.min(MAX_PLAYER_HANDS, state.freeSeats.length, Math.floor(bankroll / config.minBet)))
    : 1
  const betsDiffer = state.boxBets.some(b => b !== state.boxBets[0])

  /*
    The review after a hand (config.trainingMode). Worked out from the hand's
    record and the hands as they lie on the felt; the trail is every hand of
    the session, graded the same way.
  */
  const basicPlay = config.playStyle === 'basic'
  const review = state.gameStep === 'hand_review' && state.handReview
    ? reviewHand(state.handReview, config, state.humanHands)
    : null
  const trail = review ? handHistory.map(h => handVerdict(h, basicPlay)) : []
  const placement = useReviewPlacement()
  // The verdict on the count, printed and spoken in the same words.
  const feedback = state.countFeedback
  const countLine = (right: boolean, actual: number) =>
    right ? t('casino.review.correct') : t('casino.review.wrongActual', { value: realMinus(actual.toLocaleString(activeLocale())) })
  const countSays = feedback && {
    rc: `RC: ${countLine(feedback.rcCorrect, feedback.actualRC)}`,
    tc: `TC: ${countLine(feedback.tcCorrect, feedback.actualTC)}`,
  }
  const side = review
    ? reviewSide(state.boxSeats, seatLayout.flatMap(e => (e.type === 'bot' ? [e.seatIndex] : [])))
    : 'right'
  const playAreaRef = useRef<HTMLDivElement>(null)
  const sideStyle = useSideDock(playAreaRef, side, review !== null && placement === 'side')
  const sheetRoom = useSheetRoom(playAreaRef, review !== null && placement === 'sheet')
  const reviewProps = review && {
    review,
    rules: config.dealerHitsSoft17 ? 'H17' : 'S17',
    trail,
    target: config.sessionMode === 'hands' ? config.targetHands : undefined,
    hints: !basicPlay && config.showDeviationHints,
  }
  // An insured round's money taken apart, over the way on wherever that stands.
  const receipt = settlementReceipt(state.humanHandSettlements, state.insuranceBets)
  const reviewNext = (
    <>
      {receipt && <SettlementReceipt lines={receipt} className="mb-2" />}
      <ReviewNext onNext={actions.nextHand} />
    </>
  )

  // The ground under the table follows the theme. It used to be a hard
  // `#0c0c0c` while every label inside uses `text-content`, which does flip —
  // so in light mode the HUD, the action bar and both prompts rendered
  // near-black on near-black at about 1.05:1. The felt itself keeps its green:
  // that is a physical object, not chrome.
  return (
    <div className="flex-1 flex flex-col relative overflow-hidden bg-surface">
      {/*
        Pause Overlay.

        No entrance, and that is the point: this panel holds Resume and Quit, so
        a stalled fade-in left the session paused behind invisible controls. The
        rule that falls out of it, and out of every other case like it in this
        change — an arrival is instant or moves on transform; only a *departure*
        may fade, because a stalled departure leaves something on screen and a
        stalled arrival leaves nothing.
      */}
      <AnimatePresence>
        {state.isPaused && (
          <motion.div
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/80 z-50 flex flex-col items-center justify-center gap-6"
          >
            {justReturned ? (
              /*
                Coming back from another mode. Three things this has to do that
                the plain pause panel does not: say the session survived (the
                old behaviour destroyed it, and people will expect that for a
                while), say where it stands, and offer the fresh start that
                would otherwise mean quitting — which is worse, because quitting
                books an unfinished session into the statistics as a real one.
              */
              <div className="flex flex-col items-center gap-5 px-6 text-center" data-testid="resume-session-panel">
                <h2 className="text-3xl font-bold text-gold">{t('session.resume.title')}</h2>
                <p className="text-white/60 max-w-sm">
                  {t('session.resume.body', { hand: handNum })}
                </p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <button onClick={continueSession} data-testid="resume-continue"
                    className="px-8 py-3 bg-gold text-on-gold rounded-xl font-bold text-lg hover:bg-gold/90 cursor-pointer">
                    {t('session.resume.continue')}
                  </button>
                  <button onClick={restartSession} data-testid="resume-restart"
                    className="px-8 py-3 rounded-xl font-bold border border-white/20 text-white/80 hover:border-gold/55 hover:text-white cursor-pointer">
                    {t('session.resume.restart')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h2 className="text-3xl font-bold text-gold">{t('session.paused')}</h2>
                <div className="hidden max-sm:flex short:flex items-center gap-2" data-testid="speed-control-paused">
                  <span className="text-white/50 text-sm">{t('casino.hud.speed')}</span>
                  <div className="inline-flex p-0.5 rounded-lg bg-white/10 border border-white/15">
                    {DEALING_SPEEDS.map(s => (
                      <button
                        key={s}
                        onClick={() => setDealingSpeed(s)}
                        aria-pressed={dealingSpeed === s}
                        className={`px-3.5 py-2 rounded-md text-sm transition-colors cursor-pointer
                          ${dealingSpeed === s ? 'bg-gold text-on-gold font-semibold' : 'text-white/60 hover:text-white'}`}
                      >
                        {t(DEALING_SPEED_LABEL[s])}
                      </button>
                    ))}
                  </div>
                </div>
                <button onClick={() => actions.setPaused(false)}
                  className="px-8 py-3 bg-gold text-on-gold rounded-xl font-bold text-lg hover:bg-gold/90 cursor-pointer">
                  {t('session.resumeButton')}
                </button>
                {/* Chip red: white on the signal red measured 3.8:1. */}
                <button onClick={actions.quitSession} data-testid="quit-session"
                  className="px-8 py-3 bg-chip-red text-white rounded-xl font-bold hover:bg-chip-red/85 cursor-pointer">
                  {t('session.quit')}
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reshuffle Notification Overlay. Same rule as the pause panel above:
          it exists to be read, so it arrives rather than fades in. */}
      <AnimatePresence>
        {state.showReshuffle && (
          <motion.div
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-40 flex items-center justify-center"
            style={{ background: 'rgba(0,0,0,0.6)' }}
          >
            <div className="px-10 py-5 rounded-2xl shadow-2xl text-center"
              style={{ background: 'rgba(0,0,0,0.85)', border: '2px solid rgba(212, 168, 67, 0.5)' }}
              data-testid="reshuffle-notification"
            >
              <div className="text-gold text-xl md:text-2xl font-bold mb-1">{t('session.shuffling')}</div>
              <div className="text-white/50 text-sm">{t('session.newShoe')}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/*
        This table was cashed out in another tab. It is recorded there, so
        nothing played here from now on could be written down: the table is
        closed, with the one sentence that says why and the way out. Leaving
        goes through `onRestart`, which puts the session away without asking
        whether to discard it — there is nothing left to discard.
      */}
      {state.closedElsewhere && (
        <div ref={closedRef} className="absolute inset-0 bg-black/80 z-50 flex items-center justify-center px-6" role="alertdialog" aria-modal="true"
          aria-describedby="table-closed-elsewhere" data-testid="table-closed-elsewhere">
          <div className="surface rounded-2xl p-7 md:p-8 max-w-md w-full text-center">
            <p id="table-closed-elsewhere" className="text-base text-content">{t('casino.end.elsewhere')}</p>
            <button
              onClick={() => { onRestart?.(); setMode('home') }}
              data-testid="closed-elsewhere-menu"
              className="mt-6 px-7 py-3 rounded-xl font-bold bg-gradient-to-b from-gold-bright to-gold text-on-gold cursor-pointer"
            >
              {t('nav.backToMenu')}
            </button>
          </div>
        </div>
      )}

      {/*
        The target is reached and the next bet waits for an answer. Arrives
        instantly, like the pause panel: it holds the only way on.
      */}
      {endPromptOpen && (
        <div className="absolute inset-0 bg-black/75 z-40 flex items-center justify-center px-6" data-testid="session-end-prompt">
          <div className="surface rounded-2xl p-7 md:p-8 max-w-md w-full text-center">
            <h2 className="text-2xl md:text-3xl font-extrabold text-gold-gradient">
              {state.limitReached === 'time'
                ? t('casino.end.timeTitle', { count: config.targetMinutes })
                : t('casino.end.handsTitle', { hands: config.targetHands })}
            </h2>
            <p className="mt-3 text-sm text-content/60">{t('casino.end.body')}</p>
            <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
              <button onClick={actions.quitSession} data-testid="end-cash-out"
                className="px-7 py-3 rounded-xl font-bold bg-gradient-to-b from-gold-bright to-gold text-on-gold cursor-pointer">
                {t('casino.hud.cashOut')}
              </button>
              <button onClick={actions.keepPlaying} data-testid="end-keep-playing"
                className="px-7 py-3 rounded-xl font-bold border border-contrast/20 text-content hover:border-gold/55 cursor-pointer">
                {t('casino.end.keepPlaying')}
              </button>
            </div>
            <p className="mt-4 text-xs text-content/40">{t('casino.end.keepNote')}</p>
          </div>
        </div>
      )}

      {/*
        Status bar.

        It wraps. As one unbreakable row it needed about 700px, and on anything
        narrower the right end — Pause and Cash out, the only two ways out of a
        hand — was simply off the screen with nothing to scroll (measured on a
        390px phone, 13 Nov 2026).

        It also carries the way back to the menu while a table is running. The
        full-width row that holds that arrow on every other screen cost 44px
        above the felt, on a screen where an ordinary laptop window leaves the
        table under 400px in all; `TrainerApp` hides that row whenever this
        bar is on screen, and the arrow lives here instead, same action.
      */}
      <div
        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3 sm:px-4 py-2 bg-contrast/5 border-b border-contrast/10 text-xs shrink-0"
        data-testid="session-hud"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button
            onClick={() => { if (requestLeave('home')) setMode('home') }}
            data-testid="hud-back-to-menu"
            aria-label={t('nav.backToMenu')}
            title={t('nav.backToMenu')}
            className="grid place-items-center w-8 h-8 max-sm:w-10 max-sm:h-10 short:w-10 short:h-10 -my-1 rounded-lg border border-contrast/15 bg-contrast/5 text-gold
              hover:border-gold/40 hover:bg-gold/10 transition-colors cursor-pointer"
          >
            <ArrowLeft size={16} />
          </button>
          <span className="text-content/60">
            {t('casino.hud.hand')} <span className="text-content font-semibold">{handNum}{targetHands && handNum <= targetHands ? `/${targetHands}` : ''}</span>
          </span>
          <span className="text-content/60">
            {/* The chips in hand. Green or red says where the session stands,
                so it is taken from the session's figure, not from a bankroll
                the open bet has just left. */}
            {t('casino.hud.bankroll')} <span className={`font-semibold ${sessionNet >= 0 ? 'text-success' : 'text-error'}`} data-testid="hud-bankroll">
              {formatDollar(bankroll)}
            </span>
          </span>
          {/* On a phone the trial's label takes this figure's place: with both,
              the bar grows a third row above a felt that has none to spare,
              and at the trial table the session's result is the bankroll
              minus a starting figure that never changes. */}
          <span className={`text-content/60 ${trialActive ? 'max-sm:hidden' : ''}`} data-testid="hud-session-net">
            {t('casino.hud.session')} <span className={`font-semibold ${sessionNet >= 0 ? 'text-success' : 'text-error'}`}>
              {formatDollar(sessionNet)}
            </span>
          </span>
          {/* The trial, said once and quietly: a figure among the others in
              the bar, not a banner over the felt. */}
          {trialActive && (
            <span className="text-gold/80" data-testid="trial-hands-left">
              {trialLeft > 0 ? t('casino.trial.left', { count: trialLeft }) : t('casino.trial.lastPlayed')}
            </span>
          )}
        </div>
        {/* On a phone the bar holds what a hand needs — the money, the clock,
            sound, pause, cash out — in two rows instead of three. The shoe is
            on the felt anyway; the dealing speed moves into the pause panel. */}
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1.5 ml-auto">
          <div className="flex items-center gap-1.5 max-sm:hidden short:hidden" data-testid="shoe-progress">
            <span className="text-content/40 text-[0.6875rem]">{t('casino.hud.shoe')}</span>
            <ProgressBar
              value={shoeProgress * 100}
              height={6}
              fill="color-mix(in srgb, var(--color-gold) 60%, transparent)"
              className="w-16"
              label={t('casino.hud.shoe')}
            />
          </div>
          <div className="flex items-center gap-1 max-sm:hidden short:hidden" data-testid="speed-control">
            <span className="text-content/40 text-[0.6875rem]">{t('casino.hud.speed')}</span>
            <div className="inline-flex p-0.5 rounded-md bg-contrast/10 border border-contrast/10">
              {DEALING_SPEEDS.map(s => (
                <button
                  key={s}
                  onClick={() => setDealingSpeed(s)}
                  aria-pressed={dealingSpeed === s}
                  className={`px-2 min-h-6 rounded text-[0.6875rem] transition-colors cursor-pointer
                    ${dealingSpeed === s ? 'bg-gold text-on-gold font-semibold' : 'text-content/65 hover:text-content'}`}
                >
                  {t(DEALING_SPEED_LABEL[s])}
                </button>
              ))}
            </div>
          </div>
          {soundEnabled && config.casinoAmbience && (
            <div className="flex items-center gap-1 max-sm:hidden short:hidden" data-testid="volume-slider">
              <span className="text-content/40 text-[0.6875rem]">{Math.round(ambientVolume * 100)}%</span>
              <input
                type="range" min="0" max="1" step="0.01"
                value={ambientVolume}
                onChange={e => {
                  const v = parseFloat(e.target.value)
                  setAmbientVolume(v)
                  casinoAmbient.volume = v
                }}
                className="w-20 h-1 accent-gold cursor-pointer"
                title={t('casino.hud.ambientVolume')}
              />
            </div>
          )}
          <span className="text-content/60 tabular-nums" data-testid="session-clock">
            {formatTime(state.elapsedSeconds)}
            {config.sessionMode === 'time' && state.elapsedSeconds < config.targetMinutes * 60 && (
              <span className="text-content/35"> / {formatTime(config.targetMinutes * 60)}</span>
            )}
          </span>
          {/* The app's navigation is hidden at the table, and it held the only
              sound switch. */}
          <button
            onClick={toggleSound}
            data-testid="hud-sound-toggle"
            aria-label={t('nav.sound')}
            aria-pressed={soundEnabled}
            title={soundEnabled ? t('nav.soundOn') : t('nav.soundOff')}
            className="grid place-items-center w-8 h-8 max-sm:w-10 max-sm:h-10 short:w-10 short:h-10 -my-1 rounded-lg border border-contrast/15 text-content/70 hover:text-gold hover:border-gold/40 cursor-pointer"
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button onClick={() => actions.setPaused(true)} data-testid="pause-button"
            className="px-2.5 py-1 max-sm:px-3.5 max-sm:py-2.5 short:px-3.5 short:py-2.5 rounded-md border border-contrast/15 text-content/70 hover:text-content hover:border-contrast/30 cursor-pointer">
            {t('casino.hud.pause')}
          </button>
          <button onClick={actions.quitSession} disabled={!canCashOut} data-testid="cash-out"
            title={canCashOut ? undefined : t('casino.hud.cashOutWait')}
            className="px-2.5 py-1 max-sm:px-3.5 max-sm:py-2.5 short:px-3.5 short:py-2.5 rounded-md font-semibold text-on-gold bg-gold hover:bg-gold/90 cursor-pointer
              disabled:opacity-40 disabled:cursor-not-allowed">
            {t('casino.hud.cashOut')}
          </button>
        </div>
      </div>

      {/* The minutes are up while a hand is in play: it is finished first. */}
      {state.limitReached === 'time' && state.gameStep !== 'betting' && (
        <div className="shrink-0 px-4 py-1.5 text-center text-xs font-semibold text-gold bg-gold/10 border-b border-gold/25" data-testid="time-up-notice">
          {t('casino.hud.timeUp', { count: config.targetMinutes })}
        </div>
      )}

      {/* The table and its controls: one under the other, and side by side on
          a phone held sideways, where the height is what is scarce. */}
      <div ref={playAreaRef} className="relative flex-1 min-h-0 flex flex-col short:flex-row" data-testid="table-and-controls">
      {/* Casino Table */}
      <CasinoTable
        dealerCards={state.dealerCards}
        dealerHoleRevealed={state.dealerHoleRevealed}
        gameStep={state.gameStep}
        isDealPhase={isDealPhase}
        seatLayout={seatLayout}
        humanHands={state.humanHands}
        humanHandInfo={state.humanHandInfo}
        boxes={state.boxes}
        surrenderedHands={state.surrenderedHands}
        humanBoxSettlements={state.humanBoxSettlements}
        humanHandSettlements={state.humanHandSettlements}
        statusUnderFelt
        humanVisibleCards={state.humanVisibleCards}
        activeHandIndex={state.activeHandIndex}
        currentBet={state.currentBet}
        boxBets={state.boxBets}
        selectedBox={state.selectedBox}
        insuranceBox={state.insuranceBox}
        insuranceBets={state.insuranceBets}
        boxSeats={state.boxSeats}
        onSelectBox={multiHand ? actions.selectBox : undefined}
        onCloseBox={actions.closeBox}
        onOpenSeat={actions.openBoxAt}
        canOpenBox={multiHand && state.boxes < maxHands}
        handDoubled={state.handDoubled}
        isSurrendered={state.isSurrendered}
        humanSettlement={state.humanSettlement}
        activeBotId={state.activeBotId}
        botStatuses={state.botStatuses}
        botResults={state.botResults}
        botVisibleCards={state.botVisibleCards}
        botActiveSplitHands={state.botActiveSplitHands}
        botSplitHands={state.botSplitHands}
        bankroll={bankroll}
        cardsRemaining={cardsRemaining}
        cardsDealt={cardsDealt}
        discardCount={discardCount}
        totalCards={totalCards}
        penetration={config.penetration}
        blackjackPays={config.blackjackPays}
        dealerHitsSoft17={config.dealerHitsSoft17}
      />

      {/*
        Controls Area — a fixed height on purpose.

        The table above fits itself to whatever height is left, and the
        controls change height with every phase: chips and a Deal button,
        then four action buttons, then two inputs and a Submit. Each change
        resized the table, so the whole felt shrank and grew on every click
        — the one thing on this screen that should never move. The area is
        as tall as its tallest state (the bet panel, laid out to fit it), and
        the table has one size for the whole session. The bet panel measures 183px
        (root font 18px), so 10.25rem; 9.5rem was shorter than it and the felt
        still resized on every deal. That leaves the felt
        a 455px scene at 1080p, above TABLE_MIN_HEIGHT.
      */}
      {/* From 1024px on the bet panel is two rows (chips and Deal side by
          side) and measures 104px: the area is 7.75rem there, and the 45px it
          gives back go to the felt. */}
      <div className="shrink-0 min-h-[10.25rem] lg:min-h-[7.75rem] max-sm:min-h-[10.5rem] flex flex-col justify-center bg-contrast/5 border-t border-contrast/10 px-4 py-3
        short:w-[17rem] short:min-h-0 short:border-t-0 short:border-l short:px-2 short:py-2 short:overflow-y-auto" data-testid="controls-area">
        {/* Betting */}
        {state.gameStep === 'betting' && (
          <BettingControls
            currentBet={state.currentBet}
            minBet={config.minBet}
            maxBet={config.maxBet}
            // What this bet may be: with all hands selected, the bankroll shared
            // out; on one hand, what the other hands leave of it.
            bankroll={state.selectedBox === null
              ? Math.floor(bankroll / state.boxes)
              : bankroll - state.boxBets.reduce((sum, b, i) => sum + (i === state.selectedBox ? 0 : b), 0)}
            hands={state.boxes}
            // The seats on the felt are how a hand is opened. On a phone the
            // felt is small, so the count can be set here as well.
            // Hands are opened on the felt, on every screen: the row of
            // numbers a phone still had was a second control for the same thing.
            maxHands={1}
            focusLabel={state.boxes > 1
              ? (state.selectedBox === null ? t('casino.table.allHands') : t('casino.table.handNo', { n: state.selectedBox + 1 }))
              : undefined}
            dealAmount={betsDiffer ? state.boxBets.map(b => formatDollar(b || config.minBet)).join(' + ') : undefined}
            onHandsChange={actions.setBoxes}
            onBetChange={actions.setBet}
            onConfirm={actions.confirmBet}
            compact={compact}
            secondsLeft={clockRuns || state.gameStep === 'betting' ? betSeconds : undefined}
            secondsTotal={BET_SECONDS}
          />
        )}

        {/* Insurance */}
        {state.gameStep === 'insurance' && (
          <InsurancePrompt
            hand={state.humanHands.length > 1 && state.insuranceBox >= 0 ? state.insuranceBox : null}
            onAnswer={actions.handleInsurance}
            stake={formatDollar(state.insuranceCost)}
            affordable={state.insuranceCost > 0}
            all={state.humanHands.length > 1 && state.insuranceBox >= 0 ? {
              first: state.insuranceBox === 0,
              open: state.insuranceBox < state.humanHands.length - 1,
              stake: formatDollar(state.insuranceCostAll),
              affordable: state.insuranceCostAll > 0,
              onAnswer: take => actions.handleInsurance(take, true),
            } : undefined}
          />
        )}

        {/* Human Playing */}
        {state.gameStep === 'human_playing' && (
          <ActionButtons
            onAction={actions.handleAction}
            {...turn}
            secondsLeft={decisionSeconds}
            secondsTotal={DECISION_SECONDS}
          />
        )}

        {/* Count Check */}
        {state.gameStep === 'count_check' && (
          <div className="flex flex-col items-center gap-3 lg:flex-row lg:justify-center lg:gap-5 short:flex-col" data-testid="count-check">
            <span className="text-sm text-content">{t('casino.hud.countAsk')}</span>
            {!state.countFeedback || !countSays ? (
              <>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2">
                    <span className="text-sm text-content/60">RC:</span>
                    <Input type="number" value={state.rcInput} onChange={e => actions.setRcInput(e.target.value)}
                      data-testid="rc-input" autoFocus inputMode="numeric"
                      // 16px: below that iOS zooms the whole page when the field is focused.
                      className="px-3 py-1.5 w-20 text-center text-base" />
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="text-sm text-content/60">TC:</span>
                    <Input type="number" step="0.5" value={state.tcInput} onChange={e => actions.setTcInput(e.target.value)}
                      data-testid="tc-input" inputMode="decimal"
                      className="px-3 py-1.5 w-20 text-center text-base" />
                  </label>
                </div>
                <button onClick={actions.submitCount} data-testid="submit-count"
                  className="px-6 py-2 bg-gold text-on-gold rounded-xl font-bold hover:bg-gold/90 cursor-pointer">
                  {keyed(t('casino.hud.submitEnter'))}
                </button>
              </>
            ) : (
              <div className="text-center space-y-1">
                <LiveStatus text={`${countSays.rc}. ${countSays.tc}`} />
                <p className={`text-sm font-semibold ${state.countFeedback.rcCorrect ? 'text-success' : 'text-error'}`}>
                  {countSays.rc}
                </p>
                <p className={`text-sm font-semibold ${state.countFeedback.tcCorrect ? 'text-success' : 'text-error'}`}>
                  {countSays.tc}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Hand Review. Beside the felt on a desktop (the way on stays here),
            in this column on a phone held sideways. On an upright phone the
            sheet below holds it, and this area keeps its height under it. */}
        {reviewProps && placement === 'side' && (
          <div className="flex flex-col items-center gap-2">
            {receipt && <SettlementReceipt lines={receipt} className="w-full max-w-sm" />}
            <ReviewNext onNext={actions.nextHand} className="max-w-sm" />
          </div>
        )}
        {reviewProps && placement === 'column' && (
          <HandReview {...reviewProps} placement="column" className="h-full -mx-2 -my-2" next={reviewNext} />
        )}

        {/* Settlement */}
        {state.gameStep === 'settlement' && config.trainingMode && placement === 'side' && (
          // The next press is the review's, in this very place: one button, whose words change.
          <div className="flex flex-col items-center gap-2">
            {receipt && <SettlementReceipt lines={receipt} className="w-full max-w-sm" />}
            <ReviewNext onNext={actions.nextHand} label={withoutKeyHint(t('casino.hud.continue'))} className="max-w-sm" />
          </div>
        )}
        {state.gameStep === 'settlement' && !(config.trainingMode && placement === 'side') && (
          <div className="flex flex-col items-center gap-2">
            {receipt && <SettlementReceipt lines={receipt} className="w-full max-w-sm" />}
            <button onClick={actions.nextHand} data-testid="next-hand"
              className="px-6 py-2 bg-gold text-on-gold rounded-xl font-bold hover:bg-gold/90 cursor-pointer">
              {/* With the review after every hand switched on, this press
                  shows the review and a second one deals: two presses under
                  one label read as a button that did not work. */}
              {keyed(config.trainingMode ? t('casino.hud.continue') : t('casino.hud.nextHand'))}
            </button>
          </div>
        )}

        {/* Dealing / Bot / Dealer animation (no controls needed) */}
        {(state.gameStep === 'dealing' || state.gameStep === 'bot_playing' || state.gameStep === 'dealer_playing') && (
          // On a phone, upright or sideways, the status line is said here, where
          // nothing else is while the others play; on the felt it lay on their cards.
          // The media query is the table's own rule for its upright layout.
          <div className="h-10 flex items-center justify-center" aria-live="polite" data-testid="status-under-felt">
            <span className={`hidden short:inline ${STACKED_STATUS_CLASS} text-sm italic text-content/60`}>
              {state.gameStep === 'bot_playing' ? t('casino.table.botsPlaying')
                : state.gameStep === 'dealer_playing' ? t('casino.table.dealerPlaying') : null}
            </span>
          </div>
        )}
      </div>
      {/* The review beside the felt (a desktop): in the room left and right
          of the table where there is enough of it, over the edge of the felt
          away from the player's own seat where there is not; a long hand may
          take it down past the felt, beside the controls. Its way on stays in
          the controls, where the player's hand just was. */}
      {reviewProps && placement === 'side' && (
        <HandReview
          {...reviewProps}
          placement="side"
          side={side}
          // Until the felt is measured (and where it cannot be: no layout in
          // a test), a plain dock at the edge.
          style={sideStyle ?? { position: 'absolute', top: 14, [side]: 14, width: 368 }}
          className="z-30 surface shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] backdrop-blur-md"
        />
      )}
      {/* The review on an upright phone: a sheet over the controls, reaching
          up to just under the player's cards and no further. */}
      {reviewProps && placement === 'sheet' && (
        <HandReview
          {...reviewProps}
          placement="sheet"
          style={{ maxHeight: sheetRoom }}
          className="absolute inset-x-0 bottom-0 z-30 rounded-t-2xl border-t border-x border-contrast/12 bg-surface-2/95 backdrop-blur-md shadow-[0_-18px_40px_-18px_rgba(0,0,0,0.9)]
            pb-[var(--cookie-bar,0px)]"
          next={reviewNext}
        />
      )}
      </div>
    </div>
  )
}
