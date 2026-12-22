import { useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ArrowRight, Minus, Plus } from 'lucide-react'
import { Segmented } from '../common/ui'
import {
  BET_RAMP, MAX_DECKS, computeTrueCount, decksLeft, formatDecimal, isBlankNumber, maxCardsSeen, parseDecimal,
  type TrueCountField, type TrueCountInput,
} from '../../services/true-count-calculator'
import { pluralCount } from '../../services/plural-count'
import { learnTopicById, learnTopicPath } from '../../services/learn-topics'

/** What the visitor knows about the shoe. */
type Mode = TrueCountInput['mode']

/** The example the page opens on, so the first screen already shows an answer: +6 with three decks left. */
const START = { rc: '6', decks: '3', shoe: 6, seen: '156' }

/** The deck counts a shoe is dealt with. */
const SHOE_SIZES = [1, 2, 4, 6, 8] as const

/** The label over a control: small caps, the form's own. */
const LABEL = 'block text-[0.6875rem] font-semibold tracking-[0.14em] uppercase text-content/50 mb-1.5'

/**
 * One cell of a row of controls: label, control, hint. Side by side (from
 * `sm`) the cell's three rows are the row's own (`subgrid`), so two controls
 * stand on one line however many lines either label takes — the German and
 * Portuguese labels wrap, and the fields used to start a line or two apart.
 * The cell's own row gap is zero; the label and the hint bring their margins.
 */
const CELL = 'min-w-0 grid grid-cols-1 row-span-3 grid-rows-subgrid gap-y-0'

/** A number as a field shows it: a real minus, the locale's decimal mark. */
function draftOf(n: number, locale: string): string {
  return formatDecimal(n, locale, 2).replace(/\s/g, '')
}

/** Props of {@link NumberField}. */
interface NumberFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  /** How far − and + move the value. */
  step: number
  /** The lowest value − goes to. */
  min?: number
  /** The highest value + goes to. */
  max?: number
  error?: string | null
  hint?: ReactNode
  testId: string
}

/**
 * One number with − and + beside it. A text field, not a number field: it
 * takes "2,5" in German and a real minus, which a number field refuses.
 */
function NumberField({ label, value, onChange, step, min, max, error, hint, testId }: NumberFieldProps) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const n = parseDecimal(value) ?? 0
  const set = (next: number) => {
    const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, Math.round(next * 100) / 100))
    onChange(draftOf(clamped, i18n.language))
  }
  const stepClass = `grid place-items-center shrink-0 w-11 h-11 rounded-xl bg-contrast/5 border border-contrast/12 text-content/80
    hover:border-gold/50 hover:text-content transition-colors duration-150 cursor-pointer`
  return (
    <div className={CELL}>
      <label htmlFor={id} className={`${LABEL} self-end`}>{label}</label>
      <div className="flex items-center gap-2">
        <button type="button" className={stepClass} onClick={() => set(n - step)} aria-label={`${t('tools.tc.decrease')}: ${label}`}>
          <Minus size={18} aria-hidden />
        </button>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={e => onChange(e.target.value.replace(/[^0-9.,+\-−–]/g, ''))}
          onKeyDown={e => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              set(n + (e.key === 'ArrowUp' ? step : -step))
            }
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          data-testid={testId}
          className={`min-w-0 flex-1 h-12 rounded-xl text-center text-2xl font-extrabold tabular-nums text-content bg-black/40 border-2
            ${error ? 'border-error/70' : 'border-gold/40 hover:border-gold/70 focus:border-gold-bright'} transition-colors duration-150`}
        />
        <button type="button" className={stepClass} onClick={() => set(n + step)} aria-label={`${t('tools.tc.increase')}: ${label}`}>
          <Plus size={18} aria-hidden />
        </button>
      </div>
      {/* Always the third row, empty or not, so the cell keeps its three. */}
      <div className="min-w-0">
        {error
          ? <p id={`${id}-error`} className="mt-1.5 text-xs text-error" role="alert" data-testid={`${testId}-error`}>{error}</p>
          : hint && <p className="mt-1.5 text-xs text-content/50">{hint}</p>}
      </div>
    </div>
  )
}

/**
 * The true-count calculator: the running count and the shoe in, the true
 * count, the sum behind it and the bet it calls for out — live, as the
 * numbers change.
 *
 * Two ways to describe the shoe, because counters know it two ways: decks
 * left (estimated from the discard tray) or cards dealt since the shuffle.
 * The arithmetic, the rounding and the refusals are the service's
 * (`computeTrueCount`), which uses the engine's own division and the bet
 * ramp the trainer grades with.
 *
 * Wide screens: the inputs on the left, the answer on the right. Phones:
 * one column, the answer straight under the inputs.
 */
export function TrueCountCalculator({ header }: { header: ReactNode }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const [mode, setMode] = useState<Mode>('decks')
  const [rc, setRc] = useState(START.rc)
  const [decks, setDecks] = useState(START.decks)
  const [shoe, setShoe] = useState<number>(START.shoe)
  const [seen, setSeen] = useState(START.seen)

  const input: TrueCountInput = mode === 'decks'
    ? { mode, runningCount: parseDecimal(rc), decksRemaining: parseDecimal(decks) }
    : { mode, runningCount: parseDecimal(rc), decksInShoe: shoe, cardsSeen: parseDecimal(seen) }
  const result = computeTrueCount(input)
  const seenMax = maxCardsSeen(shoe)
  const errorText = (field: TrueCountField): string => t(`tools.tc.errors.${field}`, { max: seenMax })
  const errorFor = (field: TrueCountField): string | null =>
    !result.ok && result.field === field ? errorText(field) : null

  const seenN = parseDecimal(seen)
  const seenLeft = mode === 'cards' && seenN !== null && Number.isInteger(seenN) && seenN >= 0 && seenN <= seenMax
    ? decksLeft(shoe, seenN)
    : null

  const betSpread = learnTopicById('bet-spread')
  const step = result.ok ? BET_RAMP[result.rampStep] : null
  const meaning = !result.ok ? null
    : result.lean === 'house' ? t('tools.tc.meaning.low')
    : result.lean === 'even' ? t('tools.tc.meaning.even')
    : result.rampStep === BET_RAMP.length - 1 ? t('tools.tc.meaning.top', { units: result.units })
    : t('tools.tc.meaning.up', { units: result.units })
  // What the answer panel says when there is no answer: the reason, in the
  // words under the field it is about. Only an empty running count gets the
  // invitation — it used to be shown for every refusal, asking for a running
  // count that was already there. Empty, not unreadable: "1.5.2" is a count
  // that was typed, and gets the field's own words.
  const refusal = result.ok ? null
    : result.field === 'runningCount' && result.problem === 'missing' && isBlankNumber(rc) ? t('tools.tc.prompt')
    : errorText(result.field)

  return (
    // The width and the side padding of the public header (`PublicHeader`), so
    // the heading and the form start under the logo.
    <div
      data-testid="true-count-calculator"
      className="mx-auto w-full max-w-6xl px-4 sm:px-6 grid gap-5 lg:-mt-6
        lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-6
        [grid-template-areas:'head'_'form'_'result'] lg:[grid-template-areas:'head_result'_'form_result']"
    >
      <div className="[grid-area:head] min-w-0">{header}</div>

      <form
        className="[grid-area:form] min-w-0 lg:self-start surface rounded-2xl p-4 sm:p-5 flex flex-col gap-4"
        onSubmit={e => e.preventDefault()}
        aria-label={t('tools.tc.title')}
        data-testid="tc-form"
      >
        <div>
          <span className={LABEL}>{t('tools.tc.mode')}</span>
          <Segmented
            fluid
            size="lg"
            ariaLabel={t('tools.tc.mode')}
            value={mode}
            onChange={setMode}
            options={[
              { label: t('tools.tc.modeDecks'), value: 'decks' as Mode },
              { label: t('tools.tc.modeCards'), value: 'cards' as Mode },
            ]}
          />
        </div>

        <div className={`grid gap-4 ${mode === 'decks' ? 'sm:grid-cols-2' : ''}`}>
          <NumberField
            label={t('tools.tc.runningCount')}
            value={rc}
            onChange={setRc}
            step={1}
            min={-200}
            max={200}
            error={errorFor('runningCount')}
            testId="tc-running-count"
          />
          {mode === 'decks' && (
            <NumberField
              label={t('tools.tc.decksRemaining')}
              value={decks}
              onChange={setDecks}
              step={0.5}
              min={0.5}
              max={MAX_DECKS}
              error={errorFor('decksRemaining')}
              hint={t('tools.tc.decksHint')}
              testId="tc-decks"
            />
          )}
        </div>

        {mode === 'cards' && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div className={CELL}>
              <span className={`${LABEL} self-end`}>{t('tools.tc.decksInShoe')}</span>
              {/* `lg`: the height of the number field beside it, and a 44px target. */}
              <Segmented
                fluid
                size="lg"
                ariaLabel={t('tools.tc.decksInShoe')}
                value={shoe}
                onChange={setShoe}
                options={SHOE_SIZES.map(n => ({ label: String(n), value: n }))}
              />
              <div />
            </div>
            <NumberField
              label={t('tools.tc.cardsSeen')}
              value={seen}
              onChange={setSeen}
              step={13}
              min={0}
              max={seenMax}
              error={errorFor('cardsSeen') ?? errorFor('decksInShoe')}
              hint={seenLeft !== null ? t('tools.tc.decksLeft', { decks: formatDecimal(seenLeft, lang, 2), count: pluralCount(seenLeft, 2) }) : null}
              testId="tc-seen"
            />
          </div>
        )}
      </form>

      <section
        className="[grid-area:result] min-w-0 lg:self-start rounded-2xl p-5 sm:p-6 lg:p-7"
        style={{
          background:
            'radial-gradient(ellipse 120% 90% at 50% -10%, var(--color-felt) 0%,' +
            ' color-mix(in srgb, var(--color-felt) 82%, black) 55%, color-mix(in srgb, var(--color-felt) 58%, black) 100%)',
          border: '6px solid var(--color-wood)',
          boxShadow: '0 0 0 1px #6b4423, 0 18px 50px -18px rgba(0,0,0,0.8), inset 0 0 70px rgba(0,0,0,0.25)',
        }}
        aria-live="polite"
        data-testid="tc-result"
        data-ok={result.ok ? 'true' : 'false'}
      >
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[0.6875rem] font-bold uppercase tracking-[0.22em] text-gold-bright/80 whitespace-nowrap">{t('tools.tc.result')}</p>
            <p className="mt-1 text-6xl sm:text-7xl font-extrabold tabular-nums leading-none text-content" data-testid="tc-value">
              {result.ok ? formatCount(result.trueCount, lang) : <span className="text-content/30">?</span>}
            </p>
          </div>
          {result.ok && (
            <div className="text-right">
              <p className="text-[0.6875rem] font-bold uppercase tracking-[0.22em] text-gold-bright/80">{t('tools.tc.bet')}</p>
              <p className="mt-1 text-lg sm:text-3xl font-extrabold tabular-nums text-gold-bright whitespace-nowrap" data-testid="tc-bet">
                {t('tools.tc.betValue', { units: result.units })}
              </p>
            </div>
          )}
        </div>

        {result.ok ? (
          <>
            <p className="mt-4 font-mono text-sm sm:text-base text-content/85 tabular-nums" data-testid="tc-formula">
              {formatCount(input.runningCount ?? 0, lang)}
              {' ÷ '}{formatDecimal(result.decksRemaining, lang, 2)}
              {' = '}{formatDecimal(result.exact, lang, 2)}
              {' → '}<b className="text-content">{formatCount(result.trueCount, lang)}</b>
            </p>
            <p className="mt-1 text-sm text-content/65">{t('tools.tc.explain')}</p>
            <p className="mt-4 text-base font-semibold text-content" data-testid="tc-meaning">{meaning}</p>
            {/* No edge past ±10: half a percent a point is a rule for counts a shoe reaches. */}
            {result.edgePercent !== null && (
              <p className="mt-0.5 text-xs text-content/55 tabular-nums" data-testid="tc-edge">{t('tools.tc.edge', { edge: formatSigned(result.edgePercent, lang) })}</p>
            )}
          </>
        ) : (
          // Not announced from here: the same words under the field are an
          // alert already, and the panel is a live region.
          <p className="mt-4 text-sm text-content/70" aria-live="off" data-testid="tc-prompt">{refusal}</p>
        )}

        <div className="mt-5">
          <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-content/55 mb-2">{t('tools.tc.ladder')}</p>
          <ol className="grid grid-cols-5 gap-1.5" data-testid="tc-ladder">
            {BET_RAMP.map(s => {
              const on = step === s
              return (
                <li
                  key={s.label}
                  data-active={on ? 'true' : undefined}
                  className={`rounded-lg px-1 py-2 text-center border transition-colors duration-150
                    ${on ? 'bg-gold text-on-gold border-gold-bright shadow-[0_4px_14px_-6px_var(--color-gold)]' : 'bg-black/30 border-white/10 text-content/75'}`}
                >
                  <span className="block text-[0.625rem] sm:text-[0.6875rem] font-semibold whitespace-nowrap">{s.label.replace('TC ', '')}</span>
                  <span className="block text-base sm:text-lg font-extrabold tabular-nums">{s.units}×</span>
                </li>
              )
            })}
          </ol>
          {betSpread && (
            <Link to={learnTopicPath(betSpread)} className="mt-4 inline-flex items-center gap-1.5 min-h-10 text-sm font-semibold text-gold-bright hover:text-content" data-testid="tc-to-bet-spread">
              {t('tools.tc.toBetSpread')}
              <ArrowRight size={15} aria-hidden />
            </Link>
          )}
        </div>
      </section>
    </div>
  )
}

/**
 * A count as the trainer prints it (+2.5, −1, 0), in the locale's own
 * figures — decimal mark and grouping — so the big number and the sum under
 * it are written alike.
 */
function formatCount(n: number, locale: string): string {
  return n > 0 ? `+${formatDecimal(n, locale, 2)}` : formatDecimal(n, locale, 2)
}

/** A signed percentage figure: +1, −0.5, 0. */
function formatSigned(n: number, locale: string): string {
  return n > 0 ? `+${formatDecimal(n, locale, 1)}` : formatDecimal(n, locale, 1)
}
