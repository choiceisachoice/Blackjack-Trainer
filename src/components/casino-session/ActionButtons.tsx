import { useTranslation } from 'react-i18next'
import { Action } from '../../engine/rules/types'
import { isTouch, withoutKeyHint } from './helpers'

interface ActionButtonsProps {
  onAction: (action: Action) => void
  canDouble: boolean
  canSplit: boolean
  canSurrender: boolean
  humanBusted: boolean
  /** False for a hand that takes no more cards by choice: doubled, or a split ace. */
  canHit?: boolean
  /** False while a split ace or a doubled hand finishes by itself. */
  canStand?: boolean
  /** Seconds left for this decision; when they run out the hand stands. Omitted: no clock. */
  secondsLeft?: number
  /** The length of the decision window, for the bar. */
  secondsTotal?: number
}

/**
 * One row per action, driven by a table rather than five copied blocks.
 *
 * The previous version repeated the same `<button>` five times with only the
 * colour and the label changed, and carried **no `transition-*` class at all** —
 * so on the screen a player spends most of their time on, every hover was a hard
 * colour jump and a press produced nothing. That is the single clearest "this is
 * a mockup" tell an interface can have.
 *
 * **Deliberately CSS and not framer-motion**, although framer-motion is already
 * in the bundle and `table/ActionButtons.tsx` uses it for exactly this. The test
 * suite mocks framer-motion with `motion.div` and `motion.span` only — there is
 * no `motion.button`, and the mock's own comment records what happens when a
 * component it does not provide is rendered: "renders `undefined` as a component
 * and takes the whole tree down." A press animation is not worth a mock change
 * that would also silently drop `disabled` in every test. CSS does this better
 * here anyway, and the app-wide `prefers-reduced-motion` reset in `index.css`
 * neutralises it for free.
 */
interface ActionDef {
  action: Action
  testId: string
  labelKey: string
  /** Idle and hover fill. The ink is chosen by the fill, never by the theme. */
  fill: string
}

const ACTIONS: readonly ActionDef[] = [
  // The chip green and the chip red, as on the flashcards: white on the signal
  // green measured 2.3:1 and on the signal red 3.8:1, on the two buttons the
  // player presses most. On these it is 5.0:1 and 5.9:1, and green is still
  // "card", red still "no card".
  { action: Action.Hit, testId: 'action-hit', labelKey: 'casino.act.hit', fill: 'bg-chip-green hover:bg-chip-green/85 text-white' },
  { action: Action.Stand, testId: 'action-stand', labelKey: 'casino.act.stand', fill: 'bg-chip-red hover:bg-chip-red/85 text-white' },
  { action: Action.Double, testId: 'action-double', labelKey: 'casino.act.double', fill: 'bg-gold hover:bg-gold/80 text-on-gold' },
  { action: Action.Split, testId: 'action-split', labelKey: 'casino.act.split', fill: 'bg-chip-blue hover:bg-chip-blue/80 text-white' },
  { action: Action.Surrender, testId: 'action-surrender', labelKey: 'casino.act.surrender', fill: 'bg-contrast/10 hover:bg-contrast/20 text-content' },
]

export function ActionButtons({ onAction, canDouble, canSplit, canSurrender, humanBusted, canHit = true, canStand = true, secondsLeft, secondsTotal = 30 }: ActionButtonsProps) {
  const { t } = useTranslation()

  const isDisabled = (action: Action) => {
    if (humanBusted) return true
    if (action === Action.Hit) return !canHit
    if (action === Action.Stand) return !canStand
    if (action === Action.Double) return !canDouble
    if (action === Action.Split) return !canSplit
    if (action === Action.Surrender) return !canSurrender
    return false
  }

  const touch = isTouch()
  return (
    <div className="flex flex-col items-center gap-2" data-testid="action-controls">
      {/* The decision clock, as at an online table: a bar that runs down, red
          for the last five seconds. It says how long the hand waits. */}
      {secondsLeft !== undefined && (
        <div
          className="flex items-center gap-2"
          data-testid="decision-clock"
          role="timer"
          aria-label={t('casino.table.decisionClock')}
        >
          <span className="block w-44 h-1.5 rounded-full bg-contrast/15 overflow-hidden">
            <ClockFill secondsLeft={secondsLeft} secondsTotal={secondsTotal} />
          </span>
          <span className={`text-sm font-bold tabular-nums ${secondsLeft <= 5 ? 'text-error' : 'text-content/70'}`}>
            0:{String(Math.max(0, secondsLeft)).padStart(2, '0')}
          </span>
        </div>
      )}
      <div className="flex gap-2 flex-wrap justify-center">
        {ACTIONS.map(({ action, testId, labelKey, fill }) => (
          <button
            key={action}
            onClick={() => onAction(action)}
            data-testid={testId}
            disabled={isDisabled(action)}
            className={`px-5 py-2 rounded-lg font-semibold cursor-pointer ${fill}
              transition-[background-color,transform,box-shadow,opacity] duration-150 ease-out
              shadow-[0_1px_2px_rgba(0,0,0,0.35)]
              hover:shadow-[0_3px_10px_-3px_rgba(0,0,0,0.5)]
              active:scale-[0.97] active:shadow-[0_1px_1px_rgba(0,0,0,0.4)]
              disabled:opacity-30 disabled:cursor-not-allowed
              disabled:hover:shadow-[0_1px_2px_rgba(0,0,0,0.35)] disabled:active:scale-100`}
          >
            {/* "(H)" is a key on a keyboard. On a touch screen it is noise that
                pushes five buttons into three rows. */}
            {touch ? withoutKeyHint(t(labelKey)) : t(labelKey)}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * The fill of a clock's bar: full width, moved out of its track to the left.
 *
 * It animated `width`, which is layout on every frame for as long as a clock
 * runs — on the screen with the most on it. A transform is not. Moved rather
 * than scaled: `scaleX` would squash the bar's round end as it shrinks.
 *
 * @param secondsLeft - Seconds left on the clock
 * @param secondsTotal - The clock's length
 */
export function ClockFill({ secondsLeft, secondsTotal }: { secondsLeft: number; secondsTotal: number }) {
  const left = Math.max(0, Math.min(100, (secondsLeft / secondsTotal) * 100))
  return (
    <span
      className={`block h-full w-full rounded-full transition-transform duration-1000 ease-linear ${secondsLeft <= 5 ? 'bg-error' : 'bg-gold'}`}
      style={{ transform: `translateX(${(left - 100).toFixed(2)}%)` }}
      data-testid="clock-fill"
    />
  )
}

/** One insurance answer for all hands not asked yet. */
export interface InsuranceForAll {
  /** No hand has been answered yet: the words are "all", afterwards "the rest". */
  first: boolean
  /** Another hand is still to be asked after this one. */
  open: boolean
  /** What insuring all of them costs. */
  stake: string
  /** The money reaches for every one of them. */
  affordable: boolean
  onAnswer: (take: boolean) => void
}

const ALL_BUTTON = `px-4 py-1.5 [@media(pointer:coarse)]:min-h-10 rounded-lg text-sm font-semibold whitespace-nowrap text-content/80 border border-contrast/15
  hover:border-gold/50 hover:text-content cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed`

/**
 * The insurance question with its two answers, under the felt.
 *
 * It was markup inside the casino table's controls until the guest table
 * (`components/trial`) asked the same question; one question, one place.
 * On a touch screen the answers lose their key hint, like the five actions.
 *
 * @param hand - Which hand is asked about when the player holds several
 *   (from 0), or null for the one hand
 * @param onAnswer - true takes insurance, false declines it
 * @param stake - What taking it costs (half the bet), said on the Yes button;
 *   a table that does not show money leaves it out
 * @param affordable - false when no money is left to insure this hand with
 * @param all - With several hands: one answer for every hand not asked yet
 */
export function InsurancePrompt({ hand, onAnswer, stake, affordable = true, all }: {
  hand: number | null
  onAnswer: (take: boolean) => void
  stake?: string
  affordable?: boolean
  all?: InsuranceForAll
}) {
  const { t } = useTranslation()
  const touch = isTouch()
  const label = (key: string) => (touch ? withoutKeyHint(t(key)) : t(key))
  const one = (
    <div className="flex flex-col items-center gap-3" data-testid="insurance-controls">
      <span className="text-sm text-content" data-testid="insurance-ask">
        {hand !== null ? t('casino.hud.insuranceAskHand', { n: hand + 1 }) : t('casino.hud.insuranceAsk')}
      </span>
      <div className="flex gap-3">
        <button onClick={() => onAnswer(true)} disabled={!affordable} data-testid="insurance-yes"
          className="px-6 py-2 bg-gold text-on-gold rounded-xl font-bold hover:bg-gold/90 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
          {stake === undefined
            ? label('casino.hud.yes')
            : touch ? withoutKeyHint(t('casino.hud.yesStake', { amount: stake })) : t('casino.hud.yesStake', { amount: stake })}
        </button>
        <button onClick={() => onAnswer(false)} data-testid="insurance-no"
          className="px-6 py-2 bg-contrast/10 text-content rounded-xl font-bold hover:bg-contrast/20 cursor-pointer">
          {label('casino.hud.no')}
        </button>
      </div>
    </div>
  )
  if (!all) return one
  return (
    <div className="flex flex-col items-center gap-3 lg:flex-row lg:justify-center lg:gap-8 short:flex-col short:gap-3">
      {one}
      <span aria-hidden className="hidden lg:block short:hidden w-px self-stretch bg-contrast/12" />
      {/* On the last hand there is nothing left to answer for: the pair goes
          out of sight and keeps its place, or Yes and No would move under the
          pointer that is about to press them. */}
      <div className={`flex gap-2 lg:flex-col short:flex-row ${all.open ? '' : 'invisible'}`} data-testid="insurance-all">
        <button onClick={() => all.onAnswer(true)} disabled={!all.open || !all.affordable} data-testid="insurance-all-yes" className={ALL_BUTTON}>
          {t(all.first ? 'casino.hud.insureAll' : 'casino.hud.insureRest', { amount: all.stake })}
        </button>
        <button onClick={() => all.onAnswer(false)} disabled={!all.open} data-testid="insurance-all-no" className={ALL_BUTTON}>
          {t(all.first ? 'casino.hud.insureNone' : 'casino.hud.insureNoneOfRest')}
        </button>
      </div>
    </div>
  )
}
