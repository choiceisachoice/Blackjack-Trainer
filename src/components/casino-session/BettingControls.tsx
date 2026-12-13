import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { soundEngine } from '../../services/sound-engine'
import { formatDollar, getChipDenominations } from './helpers'
import { Chip } from './Chip'
import { ClockFill } from './ActionButtons'

interface BettingControlsProps {
  currentBet: number
  minBet: number
  maxBet: number
  bankroll: number
  onBetChange: (newBet: number) => void
  onConfirm: () => void
  /** How many hands the player takes this round; each carries the bet. */
  hands?: number
  /** The most hands the bankroll allows; the selector is hidden at 1. */
  maxHands?: number
  onHandsChange?: (hands: number) => void
  /**
   * Which hand the amount belongs to ("Hand 2", "All hands"), said in place
   * of the prompt when the player holds more than one.
   */
  focusLabel?: string
  /** What Deal will put out, when the hands carry different bets ("$25 + $50"). */
  dealAmount?: string
  /**
   * A phone: the panel has to fit the same height as on a desk, in a third of
   * the width. The prompt and the range are left out, the chips are smaller
   * so six make one row, and the clock sits in the row instead of beside it.
   */
  compact?: boolean
  /** Seconds until the table deals on its own; omitted when no clock runs. */
  secondsLeft?: number
  /** The length of the betting window, for the bar. */
  secondsTotal?: number
}

/**
 * The bet for the next hand: a typed amount, chips that add to it, and Deal.
 *
 * The amount is typeable because a bet spread is the drill — $20, $40, $80,
 * $160 as the count climbs — and with chips alone $160 took four clicks. What
 * is typed is a draft, clamped to the table limits and the bankroll only when
 * the field is left; a draft that is already a legal bet is passed on at once,
 * so Deal and the Enter shortcut both see it.
 */
export function BettingControls({ currentBet, minBet, maxBet, bankroll, onBetChange, onConfirm, secondsLeft, secondsTotal = 30, hands = 1, maxHands = 1, onHandsChange, focusLabel, dealAmount, compact = false }: BettingControlsProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<string | null>(null)
  const cap = Math.min(maxBet, bankroll)
  const legal = (n: number) => !Number.isNaN(n) && n >= minBet && n <= cap
  const commit = (raw: string) => {
    const n = parseInt(raw, 10)
    onBetChange(Number.isNaN(n) ? 0 : Math.min(Math.max(n, minBet), cap))
    setDraft(null)
  }
  return (
    // Three rows, never four: the prompt, the range and the bet placed share
    // one line, so placing a bet does not add a row. The controls area under
    // the table has one fixed height for every phase, and this panel is the
    // tallest of them — it has to fit, or the table resizes on every click.
    <div className="flex flex-col items-center gap-2" data-testid="betting-controls">
      <div className={`flex items-center flex-wrap justify-center ${compact ? 'gap-2' : 'gap-3'}`}>
        {/* With several hands the line says whose bet this is — in the prompt's
            place, so the row is no wider and never wraps into a fourth. */}
        {focusLabel
          ? <span className="text-sm font-semibold text-gold" data-testid="bet-focus">{focusLabel}</span>
          : !compact && <span className="text-sm text-content/60">{t('casino.table.placeYourBet')}</span>}
        {/* Several hands, as at an online table: each is a box of its own
            with this bet on it. In the prompt's row, so it adds no height. */}
        {onHandsChange && maxHands > 1 && (
          <span className="flex items-center gap-1.5" role="group" aria-label={t('casino.table.hands')} data-testid="hands-select">
            {!compact && <span className="text-xs text-content/50">{t('casino.table.hands')}</span>}
            <span className="flex rounded-lg border border-contrast/15 overflow-hidden">
              {Array.from({ length: maxHands }, (_, i) => i + 1).map(n => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onHandsChange(n)}
                  aria-pressed={hands === n}
                  data-testid={`hands-${n}`}
                  className={`${compact ? 'w-10 h-10 text-base' : 'w-8 h-7 text-sm'} font-bold tabular-nums cursor-pointer transition-colors
                    ${hands === n ? 'bg-gold text-on-gold' : 'text-content/70 hover:bg-contrast/10'}`}
                >{n}</button>
              ))}
            </span>
          </span>
        )}
        {!compact && (
          <span className="text-xs text-content/40" data-testid="bet-range">
            {t('casino.hud.betRange', { min: formatDollar(minBet), max: formatDollar(maxBet) })}
          </span>
        )}
        {/* The bet placed, typeable — it is the display as well as the input,
            so placing a bet still adds no row. */}
        <span className="flex items-center gap-2">
          <span className="relative">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm font-bold text-gold/70">$</span>
            <input
              type="number"
              inputMode="numeric"
              aria-label={t('casino.table.betAmount')}
              data-testid="current-bet-display"
              min={minBet}
              max={cap}
              step={1}
              placeholder={String(minBet)}
              value={draft ?? (currentBet > 0 ? currentBet : '')}
              onChange={e => {
                const raw = e.target.value
                setDraft(raw)
                const n = parseInt(raw, 10)
                if (legal(n)) onBetChange(n)
              }}
              onBlur={e => commit(e.target.value)}
              onKeyDown={e => {
                if (e.key !== 'Enter' || draft === null || legal(parseInt(draft, 10))) return
                // Not a legal bet yet: settle it first, and keep this Enter from
                // also dealing — the table's shortcut would deal the old amount.
                e.stopPropagation()
                commit(draft)
              }}
              className={`${compact ? 'w-20' : 'w-24'} pl-6 pr-1.5 py-1 rounded-lg bg-contrast/5 border border-contrast/15 text-right text-lg font-bold text-gold
                placeholder:text-content/25 focus:outline-none focus:border-gold/60 [&::-webkit-inner-spin-button]:ml-1.5`}
            />
          </span>
          {currentBet > 0 && (
            <button
              onClick={() => { setDraft(null); onBetChange(0) }}
              data-testid="clear-bet"
              aria-label={t('casino.table.clear')}
              className={`text-content/50 hover:text-error rounded bg-contrast/10 hover:bg-contrast/20 cursor-pointer transition-colors
                ${compact ? 'w-9 h-10 text-lg leading-none' : 'text-xs px-2 py-0.5'}`}
            >
              {compact ? '×' : t('casino.table.clear')}
            </button>
          )}
        </span>
      </div>
      {/*
        The chips to bet with — the same drawn chip that lands on the betting
        spot, in its denomination's colour.

        The amount a click adds is the button's text for a screen reader and
        for the tests (`getByText('+$25')`): one node, visually hidden, while
        the face of the chip shows the plain value.
      */}
      {/* On a desktop the chips and the Deal button share one row. Stacked,
          the panel was 155px tall and set the height of the whole controls
          area — on a 730px laptop window that was a quarter of the screen
          kept empty under a table drawn small to make room for it. */}
      <div className={compact ? 'contents' : 'flex flex-col items-center gap-2 lg:flex-row lg:gap-8 short:flex-col short:gap-2'}>
      {/* Beside a phone held sideways the six chips are two rows of three: a
          wrapping row left the sixth alone on a line of its own. */}
      <div className={`flex flex-wrap justify-center short:grid short:grid-cols-3 short:justify-items-center ${compact ? 'gap-2' : 'gap-2.5'}`}>
        {getChipDenominations(minBet, maxBet).map(b => (
          <button key={b}
            onClick={() => {
              const newBet = Math.min(currentBet + b, maxBet, bankroll)
              setDraft(null)
              onBetChange(newBet)
              soundEngine.chipPlace()
            }}
            disabled={b > bankroll || currentBet >= Math.min(maxBet, bankroll)}
            data-testid={`chip-${b}`}
            className="relative rounded-full cursor-pointer shadow-[0_3px_0_rgba(0,0,0,.5),0_5px_10px_rgba(0,0,0,.4)]
              transition-[transform,filter,opacity] duration-150 ease-out
              hover:-translate-y-1 hover:brightness-110
              active:translate-y-0 active:brightness-95 active:scale-[0.96]
              disabled:opacity-30 disabled:cursor-not-allowed
              disabled:hover:translate-y-0 disabled:hover:brightness-100">
            <Chip value={b} size={compact ? 46 : 54} label={formatDollar(b)} />
            <span className="sr-only">+${b}</span>
          </button>
        ))}
      </div>
      {/* The Deal button and the betting clock share a row; the clock is laid
          out beside the button, not under it, so it adds no height to a panel
          the table's size depends on. */}
      <div className={compact ? 'flex items-center gap-3' : 'relative lg:ml-24 lg:mr-12 short:mx-0'}>
      {secondsLeft !== undefined && (
        <div
          // The bar to the left of the button and the time to its right, so
          // the row is balanced about the button. Both used to hang on the
          // left with nothing opposite them.
          className={compact ? 'flex items-center whitespace-nowrap' : 'contents'}
          data-testid="bet-clock"
          role="timer"
          aria-label={`${secondsLeft}`}
        >
          <span className={`${compact ? 'hidden' : 'block absolute right-full top-1/2 -translate-y-1/2 mr-3'} w-20 h-1.5 rounded-full bg-contrast/15 overflow-hidden`}>
            <ClockFill secondsLeft={secondsLeft} secondsTotal={secondsTotal} />
          </span>
          <span className={`${compact ? '' : 'absolute left-full top-1/2 -translate-y-1/2 ml-3'} text-sm font-bold tabular-nums ${secondsLeft <= 5 ? 'text-error' : 'text-content/70'}`}>
            0:{String(Math.max(0, secondsLeft)).padStart(2, '0')}
          </span>
        </div>
      )}
      <button onClick={onConfirm} data-testid="confirm-bet"
        // An empty spot deals the minimum — what the label says, and what Enter
        // and the clock do. The button was disabled there, under "Deal — $25".
        // Only an amount that is on the spot and under the minimum holds it.
        disabled={currentBet > 0 && currentBet < minBet && bankroll >= minBet}
        className={`px-8 ${compact ? 'py-2.5' : 'py-1.5'} bg-gold text-on-gold rounded-xl font-bold hover:bg-gold/90 cursor-pointer
          transition-[background-color,transform,box-shadow,opacity] duration-150 ease-out
          shadow-[0_1px_2px_rgba(0,0,0,0.35)] hover:shadow-[0_3px_12px_-3px_var(--color-gold)]
          active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100
          disabled:hover:shadow-[0_1px_2px_rgba(0,0,0,0.35)]`}>
        {t('casino.table.deal', { amount: dealAmount ?? formatDollar(currentBet > 0 ? currentBet : minBet) + (hands > 1 ? ` × ${hands}` : '') })}
      </button>
      </div>
      </div>
    </div>
  )
}
