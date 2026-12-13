import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { Chip } from './Chip'
import { chipBreakdown, formatDollar } from './helpers'

/** One box's side bet: what it staked, and how it ended once the dealer has looked. */
export interface InsuranceBet {
  /** 0 when the hand was not insured. */
  stake: number
  outcome: 'win' | 'loss' | null
}

const SIZE = 38
/** How long the chip lies there before the dealer settles it: the books move in the same instant. */
const HOLD_MS = 1100

/**
 * The insurance, as chips on the felt beside the bet.
 *
 * Taking insurance moved the bankroll and nothing else: the side bet was only
 * ever a figure. At a table it is a second bet the player puts down, and the
 * dealer either takes it away or pays it two to one.
 *
 * Lost, the chip goes up the table to the dealer like a lost bet. Won, it
 * stays with two chips of the same value on it until the next bet.
 */
export function InsuranceChip({ bet }: { bet: InsuranceBet }) {
  const { t } = useTranslation()
  const reduced = useReducedMotion()
  const { stake, outcome } = bet
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (outcome === null) return
    const id = setTimeout(() => setHeld(true), HOLD_MS)
    return () => clearTimeout(id)
  }, [outcome])

  if (stake <= 0) return null
  const lost = held && outcome === 'loss'
  if (lost && reduced) return null
  const won = held && outcome === 'win'
  const value = chipBreakdown(stake)[0] ?? stake

  return (
    <motion.div
      className="absolute bottom-0 flex flex-col items-center pointer-events-none"
      style={{ right: 'calc(50% + 38px)' }}
      initial={reduced ? false : { y: 40, scale: 0.9 }}
      animate={lost ? { y: -150, opacity: 0, scale: 0.85 } : { y: 0, opacity: 1, scale: 1 }}
      transition={lost ? { duration: 0.55, ease: [0.4, 0, 0.9, 0.6] } : { duration: 0.28, ease: [0.2, 0.8, 0.25, 1] }}
      role="img"
      aria-hidden={lost || undefined}
      aria-label={`${t('actions.insurance')} ${won ? '+' : ''}${formatDollar(won ? stake * 2 : stake)}`}
      data-testid="insurance-chip"
      data-outcome={held ? outcome ?? undefined : undefined}
    >
      <div className="relative" style={{ width: SIZE, height: SIZE }}>
        {(won ? [0, 1, 2] : [0]).map(i => (
          <motion.div
            key={i}
            className="absolute left-0 rounded-full"
            style={{ bottom: i * 4, boxShadow: '0 2px 0 rgba(0,0,0,.45), 0 3px 6px rgba(0,0,0,.35)' }}
            initial={i === 0 || reduced ? false : { y: -150, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.45, ease: [0.2, 0.8, 0.25, 1], delay: i * 0.06 }}
          >
            <Chip value={value} size={SIZE} label={!won ? formatDollar(stake) : i === 2 ? formatDollar(stake * 2) : undefined} />
          </motion.div>
        ))}
      </div>
      {won && <span
        className="mt-1 rounded px-1 text-[0.6875rem] leading-4 font-bold tabular-nums whitespace-nowrap bg-[#15803d] text-white"
        // Drawn back up on a table drawn small, like the seat's other labels.
        style={{ zoom: 'var(--label-zoom, 1)' }}
      >+{formatDollar(stake * 2)}</span>}
    </motion.div>
  )
}
