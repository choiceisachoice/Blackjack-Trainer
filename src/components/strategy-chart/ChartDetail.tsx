import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { MousePointerClick, X } from 'lucide-react'
import { CardFace } from '../cards/CardFace'
import { ACTION_COLORS, ACTION_INK, ACTION_TEXT_COLORS, actionLabelKey, formatTC, type ChartAction, type DevInfo } from './chart-primitives'
import { ACTION_EXPLAIN_KEY, ACTION_LABEL_KEY } from './chart-action-text'
import { chartHandCards, type ChartCard } from './chart-hand-cards'

function SmallCard({ card }: { card: ChartCard }) {
  return (
    <span className="block shrink-0 w-[3.25rem] aspect-[5/7] rounded-[5px] shadow-[0_3px_8px_rgba(0,0,0,.35)]">
      <CardFace rank={card.rank} suit={card.suit} />
    </span>
  )
}

/** The hand and the dealer's card, as they would lie on the table. */
function Spot({ hand, dealer }: { hand: string; dealer: string }) {
  const { t } = useTranslation()
  const caption = 'block mt-2 text-[0.6875rem] font-medium text-white/75'
  return (
    <div
      className="flex items-end justify-around rounded-xl px-4 py-4"
      style={{ background: 'radial-gradient(120% 140% at 50% 0%, #1b6b45, #0f4a2f)' }}
      aria-hidden
    >
      <span className="text-center">
        <span className="flex justify-center gap-1.5">{chartHandCards(hand).map((c, i) => <SmallCard key={i} card={c} />)}</span>
        <span className={caption}>{t('chart.yourCards')}</span>
      </span>
      <span className="text-center">
        <span className="flex justify-center"><SmallCard card={{ rank: dealer, suit: 'Clubs' }} /></span>
        <span className={caption}>{t('casino.table.dealer')}</span>
      </span>
    </div>
  )
}

/** One side of an index play: from which true count, and what to do there. */
function CountSide({ when, action, strong = false }: { when: string; action: string; strong?: boolean }) {
  return (
    <div className={`px-3 py-2 ${strong ? 'bg-gold/10' : ''}`}>
      <div className="text-[0.6875rem] text-content/60 tabular-nums">{when}</div>
      <div className={`text-sm font-bold ${strong ? 'text-gold-bright' : 'text-content/85'}`}>{action}</div>
    </div>
  )
}

/** Props of {@link ChartDetail}. */
export interface ChartDetailProps {
  panelRef?: Ref<HTMLDivElement>
  /** Beside the chart, as a card in its column; otherwise a sheet at the foot of the screen. */
  beside: boolean
  /** The row's label: "16", "A,7", "8,8". */
  hand: string
  /** The hand as it is said: "Hard 16". */
  handName: string
  dealer: string
  action: ChartAction
  /** What to do where the play is not on offer; empty when there is nothing to say. */
  fallback: string
  deviation?: DevInfo
  onClose: () => void
}

/**
 * What one cell of the strategy chart says: the hand as cards, the play and
 * what it means, what to do where the play is not on offer, and the count
 * that changes it.
 *
 * Read out by the chart's own live region, so the panel itself announces
 * nothing.
 */
export function ChartDetail({ panelRef, beside, hand, handName, dealer, action, fallback, deviation, onClose }: ChartDetailProps) {
  const { t } = useTranslation()
  return (
    <div
      ref={panelRef}
      data-testid="chart-detail"
      data-beside={beside}
      className={beside
        ? 'surface p-5'
        : `fixed inset-x-3 z-40 mx-auto max-w-md p-4 rounded-2xl border border-contrast/20 bg-surface-2 shadow-[0_-10px_32px_rgba(0,0,0,0.65)]
           bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px)+var(--cookie-bar,0px))]
           max-h-[60vh] overflow-y-auto motion-safe:animate-[rise-in_0.2s_cubic-bezier(0.22,1,0.36,1)_both]`}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-bold text-content leading-tight">
          {t('chart.spot', { hand: handName, dealer })}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.dismiss')}
          data-testid="chart-detail-close"
          className="relative after:absolute after:-inset-1.5 -mr-1.5 grid place-items-center w-8 h-8 shrink-0 rounded-lg text-content/50 hover:text-content hover:bg-contrast/5 cursor-pointer transition-colors"
        >
          <X size={16} aria-hidden />
        </button>
      </div>

      {/* Not on the sheet: it would cover the chart it explains. */}
      {beside && <div className="mt-3.5"><Spot hand={hand} dealer={dealer} /></div>}

      <div className={`flex items-start gap-3 ${beside ? 'mt-5' : 'mt-2'}`}>
        <span
          className="grid place-items-center w-11 h-11 shrink-0 rounded-lg text-base font-extrabold"
          style={{ backgroundColor: ACTION_COLORS[action], color: ACTION_INK }}
          aria-hidden
        >
          {action}
        </span>
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-tight" style={{ color: ACTION_TEXT_COLORS[action] }} data-testid="chart-detail-action">
            {t(ACTION_LABEL_KEY[action])}
          </p>
          <p className="mt-0.5 text-sm text-content/75 leading-snug">{t(ACTION_EXPLAIN_KEY[action])}</p>
          {fallback && <p data-testid="chart-fallback" className="mt-1.5 text-sm text-content/75 leading-snug">{fallback}</p>}
        </div>
      </div>

      {deviation && (
        <div className={`border-t border-contrast/12 ${beside ? 'mt-5 pt-4' : 'mt-3 pt-3'}`} data-testid="chart-detail-count">
          <p className="flex items-center gap-2 text-sm font-semibold text-content">
            <span className="grid place-items-center min-w-5 h-5 px-1 rounded-full text-[0.6875rem] font-extrabold text-black bg-[#f0cd82]" aria-hidden>
              {deviation.index}
            </span>
            {t('chart.countDeviation')}
          </p>
          {/* The cell says Surrender and the index says Stand or Hit: both are
              right, for different tables. 16 v 10, 15 v 10 and 16 v 9 are
              no-surrender indices — they replace the *hit* a player falls
              back on where surrender is not offered. */}
          {action === 'SU' && <p className="mt-1 text-xs text-content/60">{t('chart.withoutSurrender')}</p>}
          <div className="mt-2 grid grid-cols-2 divide-x divide-contrast/12 rounded-lg border border-contrast/12 overflow-hidden text-center">
            <CountSide when={t('chart.tcBelow', { tc: formatTC(deviation.threshold) })} action={t(actionLabelKey(deviation.below))} />
            <CountSide when={t('chart.tcFrom', { tc: formatTC(deviation.threshold) })} action={t(actionLabelKey(deviation.above))} strong />
          </div>
        </div>
      )}
    </div>
  )
}

/** What stands in the chart's own column until a cell is chosen. */
export function ChartDetailEmpty() {
  const { t } = useTranslation()
  return (
    <div className="surface p-6 text-center" data-testid="chart-detail-empty">
      <span className="mx-auto grid place-items-center w-11 h-11 rounded-full bg-gold/10 text-gold" aria-hidden><MousePointerClick size={20} /></span>
      <p className="mt-3 text-base font-bold text-content">{t('chart.pickCell')}</p>
      <p className="mt-1 text-sm text-content/60 leading-snug">{t('chart.pickCellSub')}</p>
    </div>
  )
}
