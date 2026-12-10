import { useId, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Minus, Plus } from 'lucide-react'
import { countRound, parseCountAnswer, type RoundCount } from '../../services/trial-count'
import type { SettledHand } from './trial-verdict'
import { pluralCount } from '../../services/plural-count'
import { STAGE_FRAME, STAGE_MIN_HEIGHT } from './stage-layout'

interface TrialCountProps {
  /** The settled hands of the round, in the order they were played. */
  round: readonly SettledHand[]
  /** Decks in the shoe the round was dealt from. */
  numDecks: number
  /** On to the summary. */
  onDone: () => void
}

/**
 * The counting moment between the tenth hand and the summary.
 *
 * The trial grades basic strategy; what Pro sells is the count. So before
 * the result the visitor is asked the one question a counter could answer —
 * the running count now — and then shown it: the Hi-Lo count of every card
 * of the round, the dealer's included, the true count for the cards left in
 * the shoe, and what a counter does at that count. Two screens, one idea
 * each: the question, then the answer.
 *
 * Nothing is kept. The answer lives in this component's state and goes when
 * the summary takes its place; no request, no storage.
 */
export function TrialCount({ round, numDecks, onDone }: TrialCountProps) {
  const count = useMemo(
    () => countRound(round.map(h => ({ playerHands: h.hands, dealerCards: h.record.dealerFinalCards })), numDecks),
    [round, numDecks],
  )
  // undefined: still asking; null: skipped; a number: the visitor's count.
  const [answer, setAnswer] = useState<number | null | undefined>(undefined)
  if (answer === undefined) return <Ask onAnswer={setAnswer} />
  return <Reveal count={count} answer={answer} onDone={onDone} />
}

/** A count, signed the way counters write it: +3, 0, −2, +0.5. */
function useSigned() {
  const { i18n } = useTranslation()
  return (n: number, fraction = false) => new Intl.NumberFormat(i18n.language, {
    signDisplay: 'exceptZero',
    minimumFractionDigits: fraction && !Number.isInteger(n) ? 1 : 0,
    maximumFractionDigits: fraction ? 1 : 0,
  }).format(n).replace('-', '−')
}

const PANEL = `${STAGE_FRAME} ${STAGE_MIN_HEIGHT} px-5 py-8 sm:p-10 flex flex-col items-center justify-center text-center`

/** The question: what is the running count now? */
function Ask({ onAnswer }: { onAnswer: (answer: number | null) => void }) {
  const { t } = useTranslation()
  const signed = useSigned()
  const [text, setText] = useState('0')
  const parsed = parseCountAnswer(text)
  const inputId = useId()
  const step = (by: number) => setText(signed((parsed ?? 0) + by))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (parsed !== null) onAnswer(parsed)
  }
  return (
    <form className={PANEL} onSubmit={submit} data-testid="try-count-ask" noValidate>
      <div className="text-xs font-semibold tracking-[0.18em] uppercase text-gold">{t('try.count.eyebrow')}</div>
      <h3 className="mt-3 text-2xl sm:text-3xl font-bold text-content text-balance">
        <label htmlFor={inputId}>{t('try.count.question')}</label>
      </h3>
      <p className="mt-2 text-sm text-content/60 max-w-[46ch] text-balance">{t('try.count.hint')}</p>
      <ul className="mt-4 flex flex-wrap justify-center gap-2 text-xs tabular-nums" aria-label={t('try.count.rulesLabel')}>
        {(['low', 'mid', 'high'] as const).map(k => (
          <li key={k} className="rounded-full border border-contrast/15 bg-contrast/5 px-3 py-1 text-content/70">
            {t(`try.count.rule.${k}`)}
          </li>
        ))}
      </ul>

      <div className="mt-6 flex items-center gap-2">
        <StepButton label={t('try.count.less')} onClick={() => step(-1)} testId="try-count-less"><Minus size={18} /></StepButton>
        <input
          id={inputId}
          value={text}
          onChange={e => setText(e.target.value)}
          onFocus={e => e.currentTarget.select()}
          inputMode="numeric"
          autoComplete="off"
          aria-invalid={parsed === null}
          data-testid="try-count-input"
          className="w-24 h-14 rounded-xl bg-contrast/5 border border-contrast/20 focus:border-gold/70 outline-none
            text-center text-3xl font-bold tabular-nums text-content"
        />
        <StepButton label={t('try.count.more')} onClick={() => step(1)} testId="try-count-more"><Plus size={18} /></StepButton>
      </div>

      <button
        type="submit"
        disabled={parsed === null}
        data-testid="try-count-submit"
        className="mt-6 px-6 py-2.5 rounded-xl font-bold cursor-pointer bg-gold text-on-gold hover:bg-gold/90 disabled:opacity-50 disabled:cursor-default"
      >
        {t('try.count.submit')}
      </button>
      <button
        type="button"
        onClick={() => onAnswer(null)}
        data-testid="try-count-skip"
        className="mt-2 inline-flex items-center min-h-10 px-2 text-sm text-content/55 hover:text-content cursor-pointer"
      >
        {t('try.count.skip')}
      </button>
    </form>
  )
}

function StepButton({ label, onClick, testId, children }: { label: string; onClick: () => void; testId: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      data-testid={testId}
      className="grid place-items-center w-11 h-11 rounded-full border border-contrast/20 text-content/70 hover:text-gold hover:border-gold/55 cursor-pointer"
    >
      {children}
    </button>
  )
}

/** The answer: the running count, how it is made up, the true count, and the counter's bet. */
function Reveal({ count, answer, onDone }: { count: RoundCount; answer: number | null; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const signed = useSigned()
  const decks = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(count.decksLeft)
  const rc = signed(count.runningCount)
  const tc = signed(count.trueCount, true)
  const exact = answer === count.runningCount

  return (
    <div className={PANEL} data-testid="try-count-reveal" role="status">
      <div className="text-xs font-semibold tracking-[0.18em] uppercase text-gold">{t('try.count.revealEyebrow')}</div>
      <div
        className="mt-3 text-6xl sm:text-7xl font-extrabold tabular-nums text-gold-gradient leading-none"
        data-testid="try-count-rc"
        data-value={count.runningCount}
      >
        {rc}
      </div>
      <div className="mt-2 text-sm font-semibold text-content">{t('try.count.rcLabel', { cards: count.cards })}</div>
      <p className="mt-1 text-xs text-content/50 tabular-nums" data-testid="try-count-breakdown">
        {t('try.count.breakdown', { low: count.low, mid: count.neutral, high: count.high })}
      </p>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-sm text-content/70" data-testid="try-count-answer">
        {exact && <Check size={16} className="text-success shrink-0" aria-hidden />}
        {answer === null
          ? t('try.count.skipped')
          : t(exact ? 'try.count.exact' : 'try.count.youSaid', { answer: signed(answer) })}
      </p>

      <div className="mt-6 w-full max-w-[34rem] border-t border-contrast/10 pt-5">
        <p className="text-sm text-content/65 tabular-nums" data-testid="try-count-tc" data-value={count.trueCount}>
          {t('try.count.trueCount', { rc, decks, tc, count: pluralCount(count.decksLeft, 1, 1) })}
        </p>
        <p className="mt-2 text-base font-semibold text-content text-balance" data-testid="try-count-advice" data-edge={count.edge}>
          {t(`try.count.edge.${count.edge}`, { tc, units: count.units })}
        </p>
      </div>

      <button
        type="button"
        onClick={onDone}
        data-testid="try-count-done"
        className="mt-7 px-6 py-2.5 rounded-xl font-bold cursor-pointer bg-gold text-on-gold hover:bg-gold/90"
      >
        {t('try.table.toResult')}
      </button>
    </div>
  )
}
