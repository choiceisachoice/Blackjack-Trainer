import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Lock, X } from 'lucide-react'
import type { Achievement } from '../../services/achievements/achievement-types'
import { achievementDescription, achievementName } from '../../services/achievements/achievement-list'
import { ProgressBar } from '../common/ui'
import { ModalBackdrop } from '../common/ModalBackdrop'
import { AwardMedal } from './AwardMedal'
import { awardCount } from './award-count'
import { medalProgress } from './medal-progress'

/** Props of {@link AwardDetail}. */
export interface AwardDetailProps {
  achievement: Achievement
  unlocked: boolean
  /** The day it was won, already written in the reader's language. */
  date?: string
  /** The engine's progress for it (0–100). */
  progress: number
  /** The tier's colour. */
  color: string
  onClose: () => void
}

/**
 * One award, large: the medal, its tier in words, what it takes, and how far
 * along it is.
 *
 * The description used to be a 260px bubble over an 84px medal: small type,
 * and the tier only in the metal's colour (outside review, 28 Dec 2026).
 */
export function AwardDetail({ achievement, unlocked, date, progress, color, onClose }: AwardDetailProps) {
  const { t } = useTranslation()
  const titleId = useId()
  const measured = unlocked ? null : medalProgress(achievement, progress)
  const count = unlocked ? null : awardCount(achievement, progress)
  const StatusIcon = unlocked ? Check : Lock
  return (
    <ModalBackdrop onClose={onClose} scroll testId="award-detail-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="award-detail"
        onClick={e => e.stopPropagation()}
        className="surface relative w-full max-w-[25rem] p-6 pt-8 text-center overflow-hidden"
      >
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-52 pointer-events-none"
          style={{ background: `radial-gradient(60% 75% at 50% 20%, color-mix(in srgb, ${color} ${unlocked ? 20 : 9}%, transparent), transparent)` }}
        />
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="absolute top-3 right-3 z-10 grid place-items-center w-10 h-10 rounded-lg text-content/50 hover:text-content hover:bg-contrast/5 cursor-pointer transition-colors"
        >
          <X size={18} aria-hidden />
        </button>

        <span className="relative inline-block"><AwardMedal icon={achievement.icon} tier={achievement.tier} unlocked={unlocked} size={132} /></span>

        <h2 id={titleId} className="relative mt-5 text-xl font-extrabold leading-tight text-content text-balance break-words">{achievementName(achievement, t)}</h2>
        <p className="relative mt-1.5 text-base text-content/75 leading-snug text-pretty">{achievementDescription(achievement, t)}</p>

        <dl className="relative mt-6 grid grid-cols-2 divide-x divide-contrast/10 rounded-xl border border-contrast/10 bg-contrast/[0.03]">
          <div className="px-3 py-3">
            <dt className="text-xs text-content/55">{t('awards.rank')}</dt>
            <dd className="mt-0.5 text-sm font-bold" style={{ color }} data-testid="award-detail-tier">{t(`awards.tier.${achievement.tier}`)}</dd>
          </div>
          <div className="px-3 py-3">
            <dt className="text-xs text-content/55">{t('awards.status')}</dt>
            <dd className={`mt-0.5 inline-flex items-center gap-1.5 text-sm font-bold ${unlocked ? 'text-success' : 'text-content/80'}`} data-testid="award-detail-status">
              <StatusIcon size={14} strokeWidth={2.75} aria-hidden />
              {t(unlocked ? 'awards.unlocked' : 'awards.locked')}
            </dd>
          </div>
        </dl>

        {unlocked && date && <p className="relative mt-4 text-sm text-content/65" data-testid="award-detail-date">{t('awards.earnedOn', { date })}</p>}

        {measured !== null && (
          <div className="relative mt-5 text-left" data-testid="award-detail-progress">
            <div className="flex items-baseline justify-between gap-3 mb-2 text-sm">
              <span className="text-content/65">{t('awards.progress')}</span>
              <span className="font-bold text-content tabular-nums">
                {count
                  ? t('awards.countOf', { n: count.done, total: count.total })
                  : `${Math.floor(measured)} %`}
              </span>
            </div>
            <ProgressBar value={measured} height={8} fill={color} label={t('awards.progress')} />
            {count && <p className="mt-2 text-sm text-content/65" data-testid="award-detail-left">{t('awards.toGo', { n: count.total - count.done })}</p>}
          </div>
        )}
      </div>
    </ModalBackdrop>
  )
}
