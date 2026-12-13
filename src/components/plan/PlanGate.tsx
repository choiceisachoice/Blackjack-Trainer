import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useStatsStore } from '../../store/stats-store'
import { HomeOutline } from '../common/AppSkeleton'

/** The longest the plan waits, in milliseconds: longer than the history's own cloud time-out. */
const PLAN_GATE_MAX_MS = 12_000

/**
 * Holds the plan back until the session history is known.
 *
 * The plan is derived from the history, and it used to paint before the
 * history had arrived: for 200–300 ms as a new learner's ("Welcome", no
 * note), then again as the returning learner's ("Welcome back", the "4 days"
 * note inserted above the card) with everything below dropping 100–108 px.
 * Measured as a layout shift of 0.068 on a desktop and 0.105 on a phone when
 * entering from the landing page, where no loading screen covers it.
 *
 * The wait ends when the load has *ended*, not when it has found something:
 * a new account has no sessions and a failed load has nothing either, and
 * both must reach the plan. The store's own time-out bounds the cloud read;
 * `PLAN_GATE_MAX_MS` bounds everything else — a load that neither answers nor
 * fails may cost a moment, never the plan.
 *
 * @param rail - Draw the outline with the home screen's right-hand rail
 * @param children - The plan
 */
export function PlanGate({ rail = false, children }: { rail?: boolean; children: ReactNode }) {
  const { t } = useTranslation()
  const loaded = useStatsStore(s => s.loaded)
  // A history that is already in the store (a session just recorded, the
  // sign-in merge) is as good as a finished load.
  const known = useStatsStore(s => s.lifetimeStats != null)
  const loadStats = useStatsStore(s => s.loadStats)
  const [waitedOut, setWaitedOut] = useState(false)
  const ready = loaded || known

  useEffect(() => {
    if (!ready) void loadStats()
  }, [ready, loadStats])
  useEffect(() => {
    if (ready) return
    const id = setTimeout(() => setWaitedOut(true), PLAN_GATE_MAX_MS)
    return () => clearTimeout(id)
  }, [ready])

  if (ready || waitedOut) return <>{children}</>
  return (
    <div
      // On the home screen the padding is the screen's; the plan page has none around it.
      className={rail ? 'w-full' : 'w-full px-4'}
      role="status"
      aria-busy="true"
      aria-label={t('common.loadingTraining')}
      data-testid="plan-gate"
    >
      <div aria-hidden>
        <HomeOutline rail={rail} />
      </div>
    </div>
  )
}
