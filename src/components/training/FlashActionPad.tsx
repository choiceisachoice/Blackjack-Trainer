import { Check, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Action } from '../../engine/rules/types'
import { NO_INSURANCE, type FlashAnswer } from '../../engine/strategy/flashcards'
import { ACTION_KEY, ACTION_SHORTCUT, ALL_ACTIONS, INSURANCE_ANSWERS } from './deviation-utils'

/**
 * The six answers of a flashcard, as buttons in the casino table's colours.
 *
 * They were six identical grey pills, so the one decision on the screen looked
 * like the least important thing on it. The table's buttons say what each play
 * is by its colour — hit green, stand red, double gold, split blue — and a
 * learner who drills here should meet the same buttons there. The fills are
 * the table's chip colours rather than its signal green and red: white on the
 * signal green measures 2.3:1, on the chip green 5:1.
 *
 * The keys are the table's too (H, S, D, P, R), plus I for insurance, and the
 * key is shown only where there is a keyboard to press it (`hover: hover`).
 *
 * The insurance card is the one question that is not about a play: it shows
 * its two answers — insurance, no insurance (I and N) — in place of the six.
 * Offered the six, "Hit" was the right answer for two face-down cards and a
 * learner who declined by pressing Stand was marked wrong (12 Dec 2026).
 */

/** Fill and ink of an available button. The ink belongs to the fill. */
const FILL: Record<FlashAnswer, string> = {
  [Action.Hit]: 'bg-chip-green hover:bg-chip-green/85 text-white',
  [Action.Stand]: 'bg-chip-red hover:bg-chip-red/85 text-white',
  [Action.Double]: 'bg-gold hover:bg-gold/85 text-on-gold',
  [Action.Split]: 'bg-chip-blue hover:bg-chip-blue/85 text-white',
  [Action.Surrender]: 'bg-contrast/12 hover:bg-contrast/18 text-content',
  [Action.Insurance]: 'bg-contrast/12 hover:bg-contrast/18 text-content',
  [NO_INSURANCE]: 'bg-contrast/12 hover:bg-contrast/18 text-content',
}

/** Props of {@link FlashActionPad}. */
export interface FlashActionPadProps {
  /** Which answers the question offers. With "no insurance" among them, the pad is the insurance card's two buttons. */
  enabled: Record<FlashAnswer, boolean>
  /** Called with the chosen answer while the question is open. */
  onAnswer: (action: FlashAnswer) => void
  /** Once answered: what was chosen and what was right. The pad then shows both and takes no more answers. */
  answered: { chosen: FlashAnswer; correct: FlashAnswer } | null
}

/** The answer buttons of a flashcard. */
export function FlashActionPad({ enabled, onAnswer, answered }: FlashActionPadProps) {
  const { t } = useTranslation()
  const insurance = enabled[NO_INSURANCE]
  const answers: readonly FlashAnswer[] = insurance ? INSURANCE_ANSWERS : ALL_ACTIONS
  return (
    // Six in a row where the column is wide enough, three by two below that.
    // The insurance card's two lie centred over an empty copy of that grid, so
    // the pad is as tall as on every other question and the felt above it —
    // and with it the cards — keeps its size through a mixed round.
    <div className="@container relative">
      {insurance && (
        <div aria-hidden className="invisible grid grid-cols-3 gap-2 sm:gap-2.5 @3xl:grid-cols-6">
          {ALL_ACTIONS.map(a => <span key={a} className="h-12 sm:h-14" />)}
        </div>
      )}
      <div
        className={insurance
          ? 'absolute inset-0 grid grid-cols-2 place-content-center gap-2 sm:gap-2.5 mx-auto w-full max-w-2xl'
          : 'grid grid-cols-3 gap-2 sm:gap-2.5 @3xl:grid-cols-6'}
        data-testid="flash-actions"
        data-insurance={insurance ? 'true' : undefined}
      >
        {answers.map(action => {
          const on = enabled[action]
          const isRight = answered?.correct === action
          const isWrongPick = answered !== null && answered.chosen === action && !isRight
          const state = !on
            ? 'bg-transparent border border-dashed border-contrast/12 text-content/25 cursor-not-allowed'
            : answered === null
              ? `${FILL[action]} cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.35)] hover:shadow-[0_6px_16px_-6px_rgba(0,0,0,0.6)] active:scale-[0.97]`
              // Answered, the two that matter drop the play's colour and take
              // the verdict's: a wrong pick of Hit stayed chip-green and the
              // right Stand chip-red, the opposite of what they meant (9 Dec 2026).
              : isRight
                ? 'bg-success/15 border-2 border-success text-content'
                : isWrongPick
                  ? 'bg-error/15 border-2 border-error text-content'
                  : `${FILL[action]} opacity-25`
          return (
            <button
              key={action}
              type="button"
              onClick={() => on && answered === null && onAnswer(action)}
              disabled={!on || answered !== null}
              aria-keyshortcuts={on ? ACTION_SHORTCUT[action] : undefined}
              data-testid={`action-${action.toLowerCase()}`}
              className={`relative h-12 sm:h-14 rounded-xl px-1 sm:px-2 font-semibold text-[0.875rem] sm:text-base short:text-[0.8125rem]! short:px-1!
                inline-flex items-center justify-center gap-1 sm:gap-2 select-none
                transition-[background-color,box-shadow,opacity,transform] duration-150 ease-out disabled:cursor-default ${state}`}
            >
              {isRight && <Check size={18} strokeWidth={3} aria-hidden className="shrink-0 text-success" />}
              {isWrongPick && <X size={18} strokeWidth={3} aria-hidden className="shrink-0 text-error" />}
              <span className="truncate">{t(ACTION_KEY[action])}</span>
              {on && answered === null && (
                // In the corner, not beside the label: in a row of six at
                // 1440 the badge took the room "Versicherung" needed and
                // the label was cut to "Versicher…".
                <kbd
                  aria-hidden
                  className="hidden [@media(hover:hover)]:inline-grid absolute top-1 right-1 place-items-center min-w-4 h-4 px-0.5 rounded
                    text-[0.625rem] leading-none font-bold font-sans bg-black/20 border border-white/15 opacity-70"
                >
                  {ACTION_SHORTCUT[action]}
                </kbd>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
