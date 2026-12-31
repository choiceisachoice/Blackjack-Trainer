import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Trans, useTranslation } from 'react-i18next'
import { Check, CornerDownLeft, Minus, Plus, RotateCcw, Undo2, X } from 'lucide-react'
import { Chip } from '../casino-session/Chip'
import { chipBreakdown, chipColor, signBandFill } from '../casino-session/helpers'
import { DiscardTray, ShoeHousing } from '../table/ShoeProgress'
import { LiveStatus } from '../common/LiveStatus'
import { SpeedFelt } from './SpeedFelt'
import { FlashNext } from './FlashPanel'
import { pluralCount } from '../../services/plural-count'
import { BET_CHIPS, BET_CAP, betReason, cleanTcInput, money, num, parseTcInput, signed, tcFieldText, type BetAnswer, type BetQuestion } from './bet-model'

/**
 * The Bet Spread question as a table: the shoe and the discard tray, the
 * count the question gives, the table's limit sign, the betting circle and a
 * rack of chips to build the bet with. The circle takes all the room the felt
 * has left: the bet is the one thing this drill is about.
 *
 * Once the bet is placed the same felt answers: the bet stays in its circle,
 * the right bet is put down beside it when it differs, and one line under
 * them says why — true count, units on the ramp, times the minimum.
 *
 * ## Motion
 *
 * Productive throughout: a question every few seconds, chips clicked dozens
 * of times a round. A chip placed simply joins the stack (its sound says it
 * landed); the right bet is simply put down in its circle; the verdict rises 8 px over 200 ms
 * (Carbon's productive entrance, transform only, as in Flashcards); the line
 * round the felt is a 150 ms opacity change. With reduced motion nothing
 * travels — everything is simply in its place.
 */

/** Props of {@link BetFelt}. */
export interface BetFeltProps {
  question: BetQuestion
  /** The bet being built, in dollars. */
  bet: number
  /** Chips placed so far, in order (for undo). */
  placed: readonly number[]
  onChip: (value: number) => void
  onUndo: () => void
  onClear: () => void
  onPlace: () => void
  /**
   * Whether the answer is complete and the bet can be placed: chips down and,
   * for type C, a true count entered. Chips alone when left out.
   */
  canPlace?: boolean
  /** The true count entered (type C); null while the field holds no number. */
  tcAnswer: number | null
  onTcAnswer: (tc: number | null) => void
  /** The answer, once the bet is placed; null while the question is open. */
  answer: BetAnswer | null
  onNext: () => void
  /** The last question of the round: Next leads to the results. */
  last: boolean
}

/** A figure the question gives, set on the cloth in a dark plaque: the first thing to read. */
function Plaque({ label, value, testId, tone = 'gold' }: { label: string; value: string; testId?: string; tone?: 'gold' | 'plain' | 'success' }) {
  const ink = tone === 'gold' ? 'text-gold-bright' : tone === 'success' ? 'text-success' : 'text-content'
  return (
    <div className={`flex flex-col items-start min-w-0 rounded-xl sm:rounded-2xl bg-black/45 border px-2.5 py-1.5 sm:px-4 sm:py-2 short:px-2.5 short:py-1
      shadow-[0_8px_24px_-10px_rgba(0,0,0,0.8)] ${tone === 'success' ? 'border-success/45' : 'border-gold/45'}`}>
      <span className="text-[0.5625rem] sm:text-[0.6875rem] font-bold uppercase tracking-[0.12em] sm:tracking-[0.16em] text-gold-bright/80 whitespace-nowrap">{label}</span>
      <span className={`text-2xl sm:text-3xl lg:text-4xl short:text-xl font-extrabold leading-none tabular-nums whitespace-nowrap ${ink}`} data-testid={testId}>
        {value}
      </span>
    </div>
  )
}

/**
 * The table's limit sign, as it stands on a real table: an ivory card with a
 * band in the colour of the minimum's chip. The minimum is the unit of every
 * answer and changes with every question; as small print above the circle it
 * was the figure people missed.
 */
function LimitSign({ minimum, className = '' }: { minimum: number; className?: string }) {
  const { t } = useTranslation()
  const color = chipColor(minimum)
  return (
    <div
      className={`flex flex-col items-stretch overflow-hidden rounded-xl sm:rounded-2xl bg-[#f7f1e1] text-center
        shadow-[0_0_0_2px_rgba(236,200,115,.9),0_10px_26px_-8px_rgba(0,0,0,0.85)] ${className}`}
      data-testid="limit-sign"
    >
      <span
        className="px-2.5 py-1 sm:px-4 short:py-0.5 text-[0.5625rem] sm:text-[0.6875rem] font-extrabold uppercase tracking-[0.1em] sm:tracking-[0.16em] whitespace-nowrap"
        style={{ background: signBandFill(color), color: color.ink }}
      >
        {t('training.bet.tableMinimum')}
      </span>
      <span className="px-2.5 pt-1 pb-1.5 sm:px-4 sm:pb-2 short:py-0.5 text-2xl sm:text-4xl lg:text-5xl [@media(max-height:820px)]:lg:text-4xl short:text-xl font-black leading-none tabular-nums text-[#17130a]" data-testid="table-min">
        {money(minimum)}
      </span>
    </div>
  )
}

/** Room under each circle for its caption, in px. */
const CAPTION_ROOM = 34
/** Two circles narrower than this set label and amount on two lines, or the captions meet. */
const WIDE_CAPTION = 210
/** Space between the two circles of a wrong answer, in px. */
const CIRCLE_GAP = 16
/** Chips drawn at most; a taller stack tells nobody more. */
const MAX_STACK = 6
/** How far each chip of a stack stands above the one under it, of its diameter. */
const CHIP_RISE = 0.11

/** The width and height of an element, followed as it changes; 0 × 0 without layout. */
function useBoxSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => setSize(prev => {
      const next = { w: el.clientWidth, h: el.clientHeight }
      return prev.w === next.w && prev.h === next.h ? prev : next
    })
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

/**
 * The bet as one big stack in the middle of its circle, the amount on the top
 * chip. Sized so that the tallest stack still stands inside the circle: the
 * chips never change size while a bet is built.
 */
function BigStack({ amount, diameter }: { amount: number; diameter: number }) {
  const chips = chipBreakdown(amount).slice(0, MAX_STACK)
  const size = Math.round((diameter * 0.94) / (1 + CHIP_RISE * (MAX_STACK - 1)))
  const rise = Math.round(size * CHIP_RISE)
  return (
    <div className="relative" style={{ width: size, height: size + rise * Math.max(0, chips.length - 1) }} data-testid="bet-stack">
      {chips.map((value, i) => (
        <div
          key={i}
          className="absolute left-0 rounded-full"
          style={{ bottom: i * rise, boxShadow: `0 ${Math.max(2, Math.round(size * 0.025))}px 0 rgba(0,0,0,.5), 0 ${Math.round(size * 0.05)}px ${Math.round(size * 0.1)}px rgba(0,0,0,.4)` }}
        >
          <Chip value={value} size={size} label={i === chips.length - 1 ? money(amount) : undefined} />
        </div>
      ))}
    </div>
  )
}

/**
 * A betting circle printed on the felt, with the chips in it and the amount
 * under it. `ring` colours the circle once the answer is in.
 */
function BetCircle({ amount, diameter, caption, hint, stacked = false, ring = 'plain', testId }: {
  amount: number
  diameter: number
  caption?: ReactNode
  /** Said inside the circle while it is empty. */
  hint?: string
  /** Label and amount on two lines, for a circle narrower than the one line. */
  stacked?: boolean
  ring?: 'plain' | 'right' | 'wrong'
  testId?: string
}) {
  const border = ring === 'right' ? 'border-success' : ring === 'wrong' ? 'border-error' : 'border-gold-bright/60'
  return (
    <div className="flex flex-col items-center min-w-0" data-testid={testId}>
      <div
        className={`grid place-items-center shrink-0 rounded-full border-[3px] sm:border-4 ${border}
          bg-[radial-gradient(circle,rgba(0,0,0,0.2)_0%,rgba(0,0,0,0.06)_70%)] transition-colors duration-150`}
        style={{ width: diameter, height: diameter }}
        data-testid="bet-circle"
      >
        {amount > 0
          ? <BigStack amount={amount} diameter={diameter} />
          : hint && (
            <span className="max-w-[76%] text-center text-balance leading-tight font-bold text-gold-bright/60" style={{ fontSize: Math.max(11, Math.min(24, Math.round(diameter * 0.06))) }}>{hint}</span>
          )}
      </div>
      <span className={`flex items-center ${stacked ? 'flex-col leading-tight' : ''} text-[0.6875rem] sm:text-sm short:text-[0.625rem] font-bold uppercase tracking-[0.12em] sm:tracking-[0.16em] short:tracking-normal whitespace-nowrap`} style={{ height: CAPTION_ROOM }}>{caption}</span>
    </div>
  )
}

/**
 * The type-C question on the felt: the true count, typed or stepped in halves.
 *
 * The field keeps its own text and reports a number only when the text is
 * one (`parseTcInput`). It was a controlled `type="number"` that wrote 0 back
 * for everything that was not a number yet — so a typed minus vanished and
 * "-1" was graded as +1. It starts empty: a field that opened on 0 answered
 * every question whose count is 0 by itself.
 *
 * A phone's decimal keypad has no minus key (iOS), so the two steppers work
 * from an empty field (as from 0) and, on touch screens, a third button turns
 * the sign of what is typed.
 */
function TcEntry({ value, onChange }: { value: number | null; onChange: (n: number | null) => void }) {
  const { t } = useTranslation()
  // The field is mounted per question (`BetFelt` is keyed by it), so the text
  // starts from what the owner holds — nothing — and never has to follow it.
  const [text, setText] = useState(value === null ? '' : tcFieldText(value))
  const write = (next: string) => {
    setText(next)
    onChange(parseTcInput(next))
  }
  const stepBy = (delta: number) => write(tcFieldText((parseTcInput(text) ?? 0) + delta))
  const flipSign = () => write(text.startsWith('-') ? text.slice(1) : `-${text.replace(/^\+/, '')}`)
  const step = `grid place-items-center shrink-0 w-10 h-10 sm:w-11 sm:h-11 short:w-9 short:h-9 rounded-full
    bg-black/35 border border-white/15 text-content hover:bg-black/50 hover:border-gold/50 transition-colors duration-150 cursor-pointer`
  return (
    <div className="flex flex-col items-center gap-1.5 short:gap-1" data-testid="tc-entry">
      <p className="text-sm sm:text-base short:text-xs font-semibold text-content/90 text-center text-balance">{t('training.bet.whatIsTc')}</p>
      <div className="flex items-center gap-2.5 short:gap-2">
        <button type="button" onClick={() => stepBy(-0.5)} aria-label={t('training.bet.decreaseTc')} className={step} data-testid="tc-minus">
          <Minus size={18} aria-hidden />
        </button>
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={8}
          value={text}
          placeholder={'±'}
          onChange={e => write(cleanTcInput(e.target.value))}
          aria-label={t('training.bet.whatIsTc')}
          aria-describedby="tc-rule"
          data-testid="tc-input"
          className="w-20 h-11 short:h-9 rounded-xl text-center text-xl short:text-lg font-extrabold tabular-nums text-content
            placeholder:text-content/30 placeholder:font-semibold
            bg-black/40 border-2 border-gold/55 hover:border-gold/80 focus:border-gold-bright focus:outline-none"
        />
        <button type="button" onClick={() => stepBy(0.5)} aria-label={t('training.bet.increaseTc')} className={step} data-testid="tc-plus">
          <Plus size={18} aria-hidden />
        </button>
        {/* Touch screens only: where there is a keyboard, the minus key is on it. */}
        <button
          type="button"
          onClick={flipSign}
          aria-label={t('training.bet.flipSign')}
          className={`${step} hidden [@media(hover:none)]:grid text-base font-extrabold`}
          data-testid="tc-sign"
        >
          <span aria-hidden>{'+/−'}</span>
        </button>
      </div>
      {/* The rule the count is graded by, said where it is asked. */}
      <p id="tc-rule" className="text-[0.6875rem] short:text-[0.625rem] text-content/55 text-center" data-testid="tc-rule">{t('training.bet.tcHalves')}</p>
    </div>
  )
}

/** The chip rack, the two corrections and the button that places the bet. */
function Rack({ bet, placed, onChip, onUndo, onClear, onPlace, canPlace = bet > 0 }: Pick<BetFeltProps, 'bet' | 'placed' | 'onChip' | 'onUndo' | 'onClear' | 'onPlace' | 'canPlace'>) {
  const { t } = useTranslation()
  const cap = BET_CAP
  const icon = `grid place-items-center shrink-0 w-10 h-10 sm:w-11 sm:h-11 short:w-9 short:h-9 rounded-xl border border-white/12 bg-black/30
    text-content/70 hover:text-content hover:border-gold/45 transition-colors duration-150 cursor-pointer
    disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:text-content/70 disabled:hover:border-white/12`
  return (
    <div className="flex flex-col sm:flex-row short:flex-col items-center justify-center gap-2.5 sm:gap-4 short:gap-2 min-w-0" data-testid="bet-rack">
      {/* The tray: chips lie in a recess along the table's edge, as at the casino table. */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 rounded-2xl bg-black/35 border border-white/10 px-2 py-1.5 sm:px-3 sm:py-2
        shadow-[inset_0_3px_10px_rgba(0,0,0,0.55)]" role="group" aria-label={t('casino.table.placeYourBet')}>
        {BET_CHIPS.map((c, i) => (
          <button
            key={c}
            type="button"
            // A chip clicked with the mouse gives the focus back: it kept it,
            // and Enter — the key the bet button shows — then pressed the chip
            // again instead of placing the bet. A chip pressed from the
            // keyboard (`detail` 0) keeps the focus, so Tab + Enter still
            // puts chips down one after another.
            onClick={e => {
              onChip(c)
              if (e.detail > 0) e.currentTarget.blur()
            }}
            disabled={bet + c > cap}
            data-testid={`chip-${c}`}
            title={`${money(c)} · ${i + 1}`}
            className="relative rounded-full cursor-pointer shadow-[0_3px_0_rgba(0,0,0,.5),0_5px_10px_rgba(0,0,0,.4)]
              transition-[transform,filter,opacity] duration-150 ease-out
              hover:-translate-y-1 hover:brightness-110 active:translate-y-0 active:brightness-95 active:scale-[0.96]
              disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:brightness-100"
          >
            <span className="block [zoom:0.82] sm:[zoom:1] short:[zoom:0.74]">
              <Chip value={c} size={54} label={money(c)} />
            </span>
            <span className="sr-only">+{money(c)}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 min-w-0">
        <button type="button" onClick={onUndo} disabled={placed.length === 0} aria-label={t('training.bet.undo')} title={`${t('training.bet.undo')} · ⌫`} className={icon} data-testid="undo-chip">
          <Undo2 size={17} aria-hidden />
        </button>
        <button type="button" onClick={onClear} disabled={placed.length === 0} aria-label={t('casino.table.clear')} title={t('casino.table.clear')} className={icon} data-testid="clear-bet">
          <RotateCcw size={16} aria-hidden />
        </button>
        <button
          type="button"
          onClick={onPlace}
          disabled={!canPlace}
          data-testid="place-bet"
          className="lift-glow min-w-[9.5rem] h-11 sm:h-12 short:h-10 px-5 rounded-xl inline-flex items-center justify-center gap-2.5 whitespace-nowrap
            text-base font-bold text-on-gold bg-gradient-to-b from-gold-bright to-gold border border-gold/50
            shadow-[0_10px_30px_-12px_var(--color-gold)] cursor-pointer
            disabled:from-contrast/15 disabled:to-contrast/10 disabled:text-content/45 disabled:border-contrast/15 disabled:shadow-none disabled:cursor-not-allowed"
        >
          <span className="tabular-nums">{bet > 0 ? t('training.bet.placeBet', { amount: money(bet) }) : t('training.bet.placeEmpty')}</span>
          <kbd aria-hidden className="hidden [@media(hover:hover)]:inline-grid place-items-center h-6 px-1.5 rounded-md bg-black/15 border border-black/20">
            <CornerDownLeft size={14} strokeWidth={2.5} />
          </kbd>
        </button>
      </div>
    </div>
  )
}

/** Right or wrong, and the reason in one line: TC → units on the ramp × the minimum. */
function Verdict({ answer, onNext, last }: { answer: BetAnswer; onNext: () => void; last: boolean }) {
  const { t } = useTranslation()
  const reduced = useReducedMotion()
  const reason = betReason(answer.question)
  const tone = answer.correct ? 'text-success' : 'text-error'
  return (
    <motion.div
      className="w-full max-w-3xl mx-auto flex flex-col sm:flex-row short:flex-col items-stretch sm:items-center short:items-stretch gap-3 sm:gap-6 short:gap-2 min-w-0"
      data-feedback={answer.correct ? 'right' : 'wrong'}
      initial={reduced ? false : { y: 8 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.2, ease: [0, 0, 0.38, 0.9] }}
    >
      {/* The sentence carries `<h>` marks for the gold; read aloud it has none. */}
      <LiveStatus text={`${answer.correct ? t('training.common.correctBang') : t('training.common.wrongBang')} ${t(reason.key, reason.values).replace(/<\/?h>/g, '')}`} />
      <div className="flex-1 min-w-0 flex items-start gap-3 rounded-2xl bg-black/35 border border-white/10 px-3 py-2.5 sm:px-4 short:py-1.5">
        <span className={`grid place-items-center w-9 h-9 short:w-7 short:h-7 rounded-full border shrink-0
          ${answer.correct ? 'bg-success/12 border-success/40' : 'bg-error/12 border-error/40'} ${tone}`}>
          {answer.correct ? <Check size={19} strokeWidth={3} aria-hidden /> : <X size={19} strokeWidth={3} aria-hidden />}
        </span>
        <div className="min-w-0">
          <h3 className={`text-lg sm:text-xl short:text-base font-extrabold leading-tight ${tone}`} data-testid="feedback-result">
            {answer.correct ? t('training.common.correctBang') : t('training.common.wrongBang')}
          </h3>
          <p className="text-sm short:text-xs text-content/85 tabular-nums leading-snug" data-testid="feedback-explanation">
            <Trans
              i18nKey={reason.key}
              values={reason.values}
              count={reason.values.count}
              components={{ h: <span className="text-gold-bright font-bold" /> }}
            />
          </p>
        </div>
      </div>
      <FlashNext onNext={onNext} last={last} className="sm:w-auto sm:min-w-[11rem] sm:px-6 short:w-full shrink-0" />
    </motion.div>
  )
}

/**
 * What became of the type-C count: right, or what was said against what it
 * was and how it is worked out.
 */
function TcResult({ answer }: { answer: BetAnswer }) {
  const { t } = useTranslation()
  const q = answer.question
  const right = answer.tcAnswer === q.tc
  return (
    <p className={`text-center text-sm short:text-xs tabular-nums leading-snug rounded-2xl bg-black/35 border px-4 py-1.5 text-content/85 ${right ? 'border-success/35' : 'border-error/35'}`} data-testid="tc-result">
      {right ? (
        <span className="inline-flex items-center gap-1.5"><Check size={14} strokeWidth={3} className="text-success" aria-hidden />{t('training.bet.tcRight', { tc: signed(q.tc) })}</span>
      ) : (
        <Trans
          i18nKey="training.bet.tcWorked"
          values={{ said: signed(answer.tcAnswer ?? 0), right: signed(q.tc), rc: signed(q.rc), decks: num(q.remainingDecks), count: pluralCount(q.remainingDecks, 2) }}
          components={{ h: <span className="text-gold-bright font-bold" /> }}
        />
      )}
    </p>
  )
}

/** The felt of the Bet Spread drill, for the open question and its answer. */
export function BetFelt(props: BetFeltProps) {
  const { question: q, bet, tcAnswer, onTcAnswer, answer, onNext, last } = props
  const { t } = useTranslation()
  const answered = answer !== null
  // The circle answers for the bet alone. With the bet right and only the
  // true count wrong (type C) it was ringed red beside a green "right bet" of
  // the same amount; the count's own line says what was wrong there.
  const betOk = answered && answer.bet === q.correctBet
  const fromRc = q.type !== 'B'
  const totalCards = 312
  const inShoe = Math.round(q.shoeDecks * 52)
  // The cut card stays inside the cards that are left: at 1 deck the shoe is
  // past a 75% cut, and a marker drawn outside the block reads as a fault.
  // The circle is as large as the felt allows; two stand side by side when
  // the right bet is put down next to a wrong one.
  const [area, room] = useBoxSize()
  const circles = answered && !betOk ? 2 : 1
  const diameter = Math.max(72, Math.floor(Math.min(room.h - CAPTION_ROOM, (room.w - (circles - 1) * CIRCLE_GAP) / circles)))
  const stacked = circles === 2 && diameter > 0 && diameter < WIDE_CAPTION
  const penetration = q.shoeDecks <= 1.5 ? 1 - (q.shoeDecks * 0.5) / 6 : 0.75

  return (
    <SpeedFelt verdict={answered ? answer.correct : null} testId="bet-felt">
      <div
        // Upright, the givens stand in rows over the circle. From lg on they
        // stand at its sides — the counts left, the limit sign right — so the
        // circle has the felt's whole height.
        className="relative flex-1 min-h-0 grid gap-x-3 sm:gap-x-5 gap-y-2 sm:gap-y-3 [@media(max-height:820px)]:lg:gap-y-2
          grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] grid-rows-[auto_auto_auto_minmax(0,1fr)_auto]
          [grid-template-areas:'discard_sign_shoe'_'count_count_count'_'entry_entry_entry'_'bet_bet_bet'_'rack_rack_rack']
          lg:grid-cols-[12rem_minmax(0,1fr)_12rem] lg:grid-rows-[auto_auto_minmax(0,1fr)_auto]
          lg:[grid-template-areas:'discard_bet_shoe'_'count_bet_sign'_'count_bet_entry'_'rack_rack_rack']
          max-lg:short:gap-y-1.5 max-lg:short:gap-x-2 max-lg:short:grid-cols-[auto_auto_minmax(0,1fr)] max-lg:short:grid-rows-[auto_minmax(0,1fr)_auto]
          max-lg:short:[grid-template-areas:'count_sign_bet'_'entry_entry_bet'_'rack_rack_bet']"
        data-question-type={q.type}
      >
        {/* The rail: discard tray left, shoe right, as at the casino table. On a
            phone their captions would be six-pixel type, so they go. */}
        <div className={`${answered ? 'compact:hidden' : ''} [grid-area:discard] self-start justify-self-start [zoom:0.5] sm:[zoom:0.7] lg:[zoom:0.8] [@media(max-height:820px)]:lg:[zoom:0.7] max-sm:[&_span]:hidden max-lg:short:hidden`} aria-hidden>
          <DiscardTray cardCount={totalCards - inShoe} totalCards={totalCards} pxPerCard={0.3} width={72} />
        </div>
        <div className={`${answered ? 'compact:hidden' : ''} [grid-area:shoe] self-start justify-self-end [zoom:0.5] sm:[zoom:0.7] lg:[zoom:0.8] [@media(max-height:820px)]:lg:[zoom:0.7] max-sm:[&_span]:hidden max-lg:short:hidden`} aria-hidden>
          <ShoeHousing cardCount={inShoe} totalCards={totalCards} penetration={penetration} />
        </div>

        {/* What the question gives. */}
        <div className="[grid-area:count] self-start flex flex-row flex-wrap lg:flex-col items-start lg:items-stretch justify-center gap-2 sm:gap-3 short:gap-1.5 min-w-0" data-testid="bet-count">
          {fromRc ? (
            <>
              <Plaque label={t('training.bet.runningCount')} value={signed(q.rc)} testId="running-count" />
              <Plaque label={t('training.bet.remainingDecks')} value={`~${num(q.remainingDecks)}`} testId="remaining-decks" tone="plain" />
              {answered && <Plaque label={t('training.flash.trueCount')} value={signed(q.tc)} testId="tc-revealed" tone="success" />}
            </>
          ) : (
            <Plaque label={t('training.flash.trueCount')} value={signed(q.tc)} testId="true-count" />
          )}
        </div>
        <LimitSign minimum={q.tableMin} className={`[grid-area:sign] self-start justify-self-center lg:justify-self-stretch ${answered ? 'compact:hidden max-lg:short:hidden' : ''}`} />

        {/* The type-C count, asked on the felt; answered, what became of it. */}
        {q.type === 'C' && (
          <div className="[grid-area:entry] self-center lg:self-start justify-self-center min-w-0 lg:pt-2">
            {answered ? <TcResult answer={answer} /> : <TcEntry value={tcAnswer} onChange={onTcAnswer} />}
          </div>
        )}

        {/* The betting circle, over all the felt that is left. The content is
            laid out absolutely: it is sized from this box and must not size it. */}
        <div ref={area} className="[grid-area:bet] relative min-h-[7rem] short:min-h-0 min-w-0" data-testid="bet-area">
          <div className="absolute inset-0 flex items-center justify-center" style={{ gap: CIRCLE_GAP }}>
            <BetCircle
              amount={answered ? answer.bet : bet}
              diameter={diameter}
              stacked={stacked}
              ring={answered ? (betOk ? 'right' : 'wrong') : 'plain'}
              testId="your-bet"
              hint={t('training.bet.chipsBelow')}
              caption={(answered || bet > 0) && (
                <><span className="text-content/75">{t('training.bet.yourBet')}</span> <b className={`ml-1.5 text-base sm:text-xl short:text-sm tabular-nums tracking-normal ${answered ? (betOk ? 'text-success' : 'text-error') : 'text-content'}`}>{money(answered ? answer.bet : bet)}</b></>
              )}
            />
            {answered && !betOk && (
              <BetCircle
                amount={q.correctBet}
                diameter={diameter}
                stacked={stacked}
                ring="right"
                testId="right-bet"
                caption={<><span className="text-content/75">{t('training.bet.rightBet')}</span> <b className="ml-1.5 text-base sm:text-xl short:text-sm tabular-nums tracking-normal text-success">{money(q.correctBet)}</b></>}
              />
            )}
          </div>
        </div>

        <div className="[grid-area:rack] self-end min-w-0">
          {answered
            ? <Verdict answer={answer} onNext={onNext} last={last} />
            : <Rack {...props} />}
        </div>
      </div>
    </SpeedFelt>
  )
}
