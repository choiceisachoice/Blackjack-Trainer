import { useTranslation } from 'react-i18next'
import { formatDollar } from './helpers'
import type { ReceiptLine } from './settlement-receipt'

const signed = (n: number) => `${n > 0 ? '+' : ''}${formatDollar(n)}`

/**
 * The round's money in three figures: the hands, the insurance, the net.
 *
 * Stands over the way on after an insured round, where the eye goes next, and
 * not on the felt: a second line under a seat has no room there.
 *
 * @param lines - From `settlementReceipt`
 */
export function SettlementReceipt({ lines, className = '' }: { lines: readonly ReceiptLine[]; className?: string }) {
  const { t } = useTranslation()
  return (
    <dl
      className={`flex items-stretch justify-center rounded-xl border border-contrast/12 bg-contrast/[0.04] divide-x divide-contrast/10 tabular-nums ${className}`}
      aria-label={t('casino.receipt.title')}
      data-testid="settlement-receipt"
    >
      {lines.map(line => (
        <div
          key={line.id}
          className={`flex-1 min-w-0 px-3 py-1 text-center ${line.id === 'net' ? 'bg-gold/[0.07] rounded-r-[0.7rem]' : ''}`}
          data-testid={`receipt-${line.id}`}
        >
          <dt className="text-[0.6875rem] leading-tight text-content/55 whitespace-nowrap">{t(line.labelKey)}</dt>
          <dd className={`text-sm leading-snug font-bold ${line.amount > 0 ? 'text-success' : line.amount < 0 ? 'text-error' : 'text-content'}`}>
            {signed(line.amount)}
          </dd>
        </div>
      ))}
    </dl>
  )
}
