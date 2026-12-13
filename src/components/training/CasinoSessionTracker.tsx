import { useState, useMemo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { activeLocale } from '../../i18n'
import {
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Area,
  AreaChart,
} from 'recharts'
import {
  ArrowRight, Check, ClipboardList, Club, Flame, GraduationCap, Layers, LineChart, ListChecks, Lock,
  Pencil, Target, Trash2, TrendingDown, TrendingUp, Trophy,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  useCasinoSessionTrackerStore,
  type TrackedCasinoSession,
} from '../../store/casino-session-tracker-store'
import { Input } from '../common/ui'
import { TrackerIntro } from '../simulator/TrackerIntro'
import { axisDollars, trackerPercent } from '../simulator/tracker-format'
import { useAppStore } from '../../store/app-store'
import { useIsPro } from '../../store/entitlement-store'
import { useTrialLeft } from '../../store/casino-trial-store'
import { isModeLocked } from '../../services/pro-features'
import { durationText } from '../../services/duration'
import { MINUS } from '../../utils/real-minus'

// ── Helpers ─────────────────────────────────────────────────────────

function fmtDollar(n: number, showSign = false): string {
  const sign = showSign && n > 0 ? '+' : n < 0 ? MINUS : ''
  return `${sign}$${Math.abs(n).toLocaleString(activeLocale(), { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
}

function fmtDate(dateStr: string): string {

  const d = new Date(dateStr + 'T12:00:00')
  return d.toLocaleDateString(activeLocale(), { month: 'short', day: 'numeric', year: 'numeric' })
}

/**
 * The starting-bankroll field's example: 10000 in the reader's digits and,
 * deliberately, without a thousands separator.
 *
 * It read "10,000" — an English separator on every language's screen.
 * Grouped for German it would read "10.000", and this is a number input,
 * which takes "." as the decimal point whatever the language: someone copying
 * the example would start a real-money log at $10. Plain digits are the one
 * form the field reads the same everywhere.
 */
function exampleBankroll(): string {
  return (10_000).toLocaleString(activeLocale(), { useGrouping: false })
}

/** The starting bankroll the first screen offers. Plain digits: a number input reads them in every language. */
const DEFAULT_BANKROLL = '10000'

/**
 * A day a few days back, short, in the reader's language — for the example
 * rows of the first screen.
 *
 * @param daysAgo - How many days before today
 */
function sampleDay(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86_400_000)
  return d.toLocaleDateString(activeLocale(), { month: 'short', day: 'numeric' })
}

function fmtDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  return durationText({ hours: Math.floor(mins / 60), minutes: mins % 60 })
}

function winRateGlow(rate: number): string {
  if (rate > 0.55) return '0 0 20px rgba(34, 197, 94, 0.25), 0 0 40px rgba(34, 197, 94, 0.08)'
  if (rate >= 0.45) return '0 0 20px rgba(234, 179, 8, 0.2), 0 0 40px rgba(234, 179, 8, 0.05)'
  return '0 0 20px rgba(239, 68, 68, 0.2), 0 0 40px rgba(239, 68, 68, 0.05)'
}

function profitGlow(profit: number): string {
  if (profit > 0) return '0 0 20px rgba(34, 197, 94, 0.25), 0 0 40px rgba(34, 197, 94, 0.08)'
  if (profit < 0) return '0 0 20px rgba(239, 68, 68, 0.2), 0 0 40px rgba(239, 68, 68, 0.05)'
  return 'none'
}

function gradeColor(grade: string): string {
  // Token, not a literal: pure gold on the light theme's white card is about
  // 1.3:1 — the best grade in the app was the least readable thing on it.
  if (grade === 'A+') return 'text-gold'
  if (grade === 'A') return 'text-green-400'
  if (grade === 'B+' || grade === 'B') return 'text-green-300'
  if (grade === 'C') return 'text-yellow-400'
  return 'text-red-400'
}

// ── Chart types ─────────────────────────────────────────────────────

interface ChartDataPoint {
  label: string
  date: string
  bankroll: number
  profit: number
  grade: string
  score: number
  hands: number
}

// ── Custom Tooltip ──────────────────────────────────────────────────

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: ChartDataPoint }> }) {
  const { t } = useTranslation()
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="bg-casino-bg border border-contrast/20 rounded-lg p-3 text-sm shadow-lg">
      <p className="text-content/70 text-xs">{d.date}</p>
      {d.profit !== 0 && (
        <p className={d.profit > 0 ? 'text-green-400' : 'text-red-400'}>
          {fmtDollar(d.profit, true)}
        </p>
      )}
      {d.grade && (
        <p className="text-content/60 text-xs">{t('tracker.gradeScore', { grade: d.grade, pct: d.score.toFixed(0) })}</p>
      )}
      {d.hands > 0 && (
        <p className="text-content/60 text-xs">{t('tracker.nHands', { n: d.hands, count: d.hands })}</p>
      )}
      <p className="text-content font-bold mt-1">{t('sim.bankrollAt', { v: fmtDollar(d.bankroll) })}</p>
    </div>
  )
}

// ── Component ───────────────────────────────────────────────────────

export function CasinoSessionTracker() {
  const { t } = useTranslation()
  const sessions = useCasinoSessionTrackerStore(s => s.sessions)
  const startingBankroll = useCasinoSessionTrackerStore(s => s.startingBankroll)
  const setStartingBankroll = useCasinoSessionTrackerStore(s => s.setStartingBankroll)
  const deleteSession = useCasinoSessionTrackerStore(s => s.deleteSession)
  const getCurrentBankroll = useCasinoSessionTrackerStore(s => s.getCurrentBankroll)
  const getTotalProfit = useCasinoSessionTrackerStore(s => s.getTotalProfit)
  const getWinRate = useCasinoSessionTrackerStore(s => s.getWinRate)
  const getAvgScore = useCasinoSessionTrackerStore(s => s.getAvgScore)
  const getBestSession = useCasinoSessionTrackerStore(s => s.getBestSession)
  const getWorstSession = useCasinoSessionTrackerStore(s => s.getWorstSession)
  const getSessionCount = useCasinoSessionTrackerStore(s => s.getSessionCount)
  const getWinningStreak = useCasinoSessionTrackerStore(s => s.getWinningStreak)
  const getLosingStreak = useCasinoSessionTrackerStore(s => s.getLosingStreak)
  const getTotalHands = useCasinoSessionTrackerStore(s => s.getTotalHands)

  // ── Onboarding state ──
  const [onboardingBankroll, setOnboardingBankroll] = useState(DEFAULT_BANKROLL)
  const setMode = useAppStore(s => s.setMode)
  const isPro = useIsPro()
  const trialLeft = useTrialLeft()
  const tableLocked = isModeLocked('casinoSession', isPro, trialLeft > 0)
  const isOnboarding = startingBankroll === 0 && sessions.length === 0

  // ── Delete confirmation ──
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  // ── Edit starting bankroll inline ──
  const [isEditingStart, setIsEditingStart] = useState(false)
  const [editStartValue, setEditStartValue] = useState('')

  // ── Computed values ──
  const currentBankroll = getCurrentBankroll()
  const totalProfit = getTotalProfit()
  const winRate = getWinRate()
  const avgScore = getAvgScore()
  const bestSession = getBestSession()
  const worstSession = getWorstSession()
  const sessionCount = getSessionCount()
  const winningStreak = getWinningStreak()
  const losingStreak = getLosingStreak()
  const totalHands = getTotalHands()
  const roi = startingBankroll > 0 ? totalProfit / startingBankroll : 0

  // ── Chart data ──
  const chartData = useMemo((): ChartDataPoint[] => {
    const sorted = [...sessions].sort((a, b) => a.timestamp - b.timestamp)
    const data: ChartDataPoint[] = [
      { label: t('tracker.start'), date: t('tracker.start'), bankroll: startingBankroll, profit: 0, grade: '', score: 0, hands: 0 },
    ]
    sorted.forEach((session, i) => {
      const prevBankroll = data[i].bankroll
      data.push({
        label: `#${i + 1}`,
        date: fmtDate(session.date),
        bankroll: prevBankroll + session.profit,
        profit: session.profit,
        grade: session.grade,
        score: session.overallScore,
        hands: session.handsPlayed,
      })
    })
    return data
    // `t` is a dependency because the first point is labelled "Start" — the
    // chart has to be rebuilt when the language changes, or its origin keeps
    // the previous language's word.
  }, [sessions, startingBankroll, t])

  // ── Session list (newest first) ──
  const sortedSessions = useMemo(() =>
    [...sessions].sort((a, b) => b.timestamp - a.timestamp),
    [sessions],
  )

  const handleDelete = useCallback((id: string) => {
    deleteSession(id)
    setConfirmDeleteId(null)
  }, [deleteSession])

  const handleStartTracking = useCallback(() => {
    const amount = parseFloat(onboardingBankroll)
    if (isNaN(amount) || amount <= 0) return
    setStartingBankroll(amount)
  }, [onboardingBankroll, setStartingBankroll])

  // ── First screen: no table played yet ──
  // This log fills itself — every cashed-out table lands here — so the one
  // action is to go and play. The starting bankroll stays settable, quietly:
  // without it the first table's own bankroll is used (record-session.ts).
  if (isOnboarding) {
    const amount = parseFloat(onboardingBankroll)
    const valid = !isNaN(amount) && amount > 0
    return (
      <TrackerIntro
        testId="cs-tracker"
        icon={ClipboardList}
        kicker={t('tracker.title')}
        title={t('tracker.intro.title')}
        body={t('tracker.intro.body')}
        points={[
          { icon: LineChart, text: t('tracker.intro.point1') },
          { icon: ListChecks, text: t('tracker.intro.point2') },
          { icon: Trophy, text: t('tracker.intro.point3') },
        ]}
        sample={{
          stats: [
            { label: t('tracker.sessions'), value: '8' },
            { label: t('tracker.avgScore'), value: trackerPercent(0.86), tone: 'up' },
            { label: t('tracker.hands'), value: (612).toLocaleString(activeLocale()) },
          ],
          curve: [1000, 1120, 860, 1200, 1120, 1530, 1590, 2110, 1930],
          rows: [
            { primary: `${sampleDay(2)} · ${t('tracker.deckMin', { decks: 6, min: '$10' })}`, secondary: t('tracker.nHands', { n: 84, count: 84 }), amount: -180, tag: 'B', tagClass: gradeColor('B') },
            { primary: `${sampleDay(6)} · ${t('tracker.deckMin', { decks: 6, min: '$10' })}`, secondary: t('tracker.nHands', { n: 102, count: 102 }), amount: 520, tag: 'A+', tagClass: gradeColor('A+') },
            { primary: `${sampleDay(9)} · ${t('tracker.deckMin', { decks: 8, min: '$25' })}`, secondary: t('tracker.nHands', { n: 75, count: 75 }), amount: 60, tag: 'B+', tagClass: gradeColor('B+') },
          ],
        }}
      >
        <div className="flex flex-col gap-4 max-w-md">
          <button
            type="button"
            onClick={() => setMode('casinoSession')}
            data-testid="cs-tracker-play"
            className="lift-glow self-start h-12 px-6 rounded-xl inline-flex items-center justify-center gap-2.5 text-base font-bold text-on-gold whitespace-nowrap
              bg-gradient-to-b from-gold-bright to-gold border border-gold/50 shadow-[0_10px_30px_-12px_var(--color-gold)] cursor-pointer"
          >
            {tableLocked ? <Lock size={16} aria-hidden /> : <Club size={17} aria-hidden />}
            {t('tracker.intro.play')}
            <ArrowRight size={17} aria-hidden />
          </button>
          <form
            className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-content/50"
            onSubmit={e => { e.preventDefault(); handleStartTracking() }}
          >
            <label htmlFor="cs-onboarding-bankroll">{t('tracker.intro.bankrollLabel')}</label>
            <span className="relative">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-content/45">$</span>
              <Input
                id="cs-onboarding-bankroll"
                type="number"
                inputMode="decimal"
                min="1"
                value={onboardingBankroll}
                onChange={e => setOnboardingBankroll(e.target.value)}
                placeholder={exampleBankroll()}
                data-testid="onboarding-bankroll-input"
                className="w-28 h-9 [@media(pointer:coarse)]:h-11 pl-6 pr-2 tabular-nums"
              />
            </span>
            <button
              type="submit"
              data-testid="start-tracking-btn"
              disabled={!valid}
              className="h-9 [@media(pointer:coarse)]:h-11 px-3 rounded-lg text-xs font-semibold text-content/80 bg-contrast/8 border border-contrast/15 hover:bg-contrast/12 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {t('tracker.intro.setBankroll')}
            </button>
            <span className="basis-full">{t('tracker.intro.bankrollNote')}</span>
          </form>
        </div>
      </TrackerIntro>
    )
  }

  // ── Main Tracker View ──
  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 lg:px-8 space-y-6" data-testid="cs-tracker">
      {/* Header */}
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-gold-gradient">{t('tracker.title')}</h1>
        <p className="text-sm text-content/50">{t('tracker.sub')}</p>
      </div>

      {/* Wide, the log is a dashboard: the figures, the curve and the records
          on the left, the sessions beside them — it used to be one 1,900px-wide
          stack, every row a date on the far left and a bin on the far right. */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] xl:items-start">
        <div className="min-w-0 space-y-6">
    {/* ── Section A: Overview ── */}
          <section data-testid="overview-section">
            <div className="text-center mb-4">
              <p className="text-xs text-content/40 mb-1">{t('tracker.currentBankroll')}</p>
              <p className={`text-4xl font-bold ${currentBankroll >= startingBankroll ? 'text-green-400' : 'text-red-400'}`}
                data-testid="current-bankroll">
                {fmtDollar(currentBankroll)}
              </p>
              <div className="text-sm text-content/50 mt-1 flex items-center justify-center gap-1 flex-wrap" data-testid="overview-summary">
                {isEditingStart ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span>{t('tracker.startingPrefix')} $</span>
                    <Input
                      type="number"
                      value={editStartValue}
                      onChange={e => setEditStartValue(e.target.value)}
                      data-testid="edit-starting-input"
                      className="w-24 px-2 py-0.5 text-center"
                      autoFocus
                    />
                    <button
                      onClick={() => {
                        const amount = parseFloat(editStartValue)
                        if (!isNaN(amount) && amount > 0) setStartingBankroll(amount)
                        setIsEditingStart(false)
                      }}
                      data-testid="save-starting-btn"
                      className="text-xs text-green-400 hover:text-green-300 cursor-pointer font-semibold"
                    >
                      {t('tracker.save')}
                    </button>
                    <button
                      onClick={() => setIsEditingStart(false)}
                      data-testid="cancel-starting-btn"
                      className="text-xs text-content/40 hover:text-content cursor-pointer"
                    >
                      {t('tracker.cancel')}
                    </button>
                  </span>
                ) : (
                  <span>
                    {t('tracker.startingPrefix')} {fmtDollar(startingBankroll)}
                    <button
                      onClick={() => { setEditStartValue(String(startingBankroll)); setIsEditingStart(true) }}
                      data-testid="edit-starting-btn"
                      className="inline-grid place-items-center align-middle w-10 h-10 -my-2 rounded-lg text-content/40 hover:text-gold cursor-pointer transition-colors"
                      title={t('tracker.editStarting')}
                      aria-label={t('tracker.editStarting')}
                    >
                      <Pencil size={14} aria-hidden />
                    </button>
                  </span>
                )}
                {' \u2502 '}
                {t('tracker.profit')} <span className={totalProfit >= 0 ? 'text-green-400' : 'text-red-400'}>{fmtDollar(totalProfit, true)}</span>
                {' \u2502 '}
                {t('tracker.roi')} <span className={roi >= 0 ? 'text-green-400' : 'text-red-400'}>{trackerPercent(roi, { digits: 1, signed: true })}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" data-testid="stat-cards">
              {/* Sessions */}
              <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-3 text-center">
                <p className="text-xs text-content/50">{t('tracker.sessions')}</p>
                <p className="text-xl font-bold text-content" data-testid="stat-sessions">{sessionCount}</p>
              </div>

              {/* Win Rate */}
              <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-3 text-center transition-shadow"
                style={{ boxShadow: sessionCount > 0 ? winRateGlow(winRate) : 'none' }}>
                <p className="text-xs text-content/50">{t('tracker.winRate')}</p>
                <p className={`text-xl font-bold ${winRate > 0.55 ? 'text-green-400' : winRate >= 0.45 ? 'text-yellow-400' : 'text-red-400'}`}
                  data-testid="stat-winrate">
                  {sessionCount > 0 ? trackerPercent(winRate) : '\u2014'}
                </p>
              </div>

              {/* Avg Score */}
              <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-3 text-center transition-shadow"
                style={{ boxShadow: sessionCount > 0 ? profitGlow(avgScore > 80 ? 1 : avgScore > 60 ? 0 : -1) : 'none' }}>
                <p className="text-xs text-content/50">{t('tracker.avgScore')}</p>
                <p className={`text-xl font-bold ${avgScore >= 80 ? 'text-green-400' : avgScore >= 60 ? 'text-yellow-400' : 'text-red-400'}`}
                  data-testid="stat-avg-score">
                  {sessionCount > 0 ? trackerPercent(avgScore / 100) : '\u2014'}
                </p>
              </div>

              {/* Total Hands */}
              <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-3 text-center">
                <p className="text-xs text-content/50">{t('tracker.hands')}</p>
                <p className="text-xl font-bold text-content" data-testid="stat-hands">
                  {totalHands > 0 ? totalHands.toLocaleString(activeLocale()) : '\u2014'}
                </p>
              </div>
            </div>
          </section>

          {/* ── Section B: Chart ── */}
          <section data-testid="chart-section">
            <h2 className="text-lg font-semibold text-content mb-3">{t('tracker.bankrollHistory')}</h2>
            <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-4">
              {sessions.length > 0 ? (
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={chartData} margin={{ top: 5, right: 10, bottom: 5, left: 10 }}>
                    <defs>
                      <linearGradient id="csTrackerGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={totalProfit >= 0 ? '#22c55e' : '#ef4444'} stopOpacity={0.2} />
                        <stop offset="95%" stopColor={totalProfit >= 0 ? '#22c55e' : '#ef4444'} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11 }}
                      axisLine
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickFormatter={axisDollars}
                      axisLine={false}
                      tickLine={false}
                      width={50}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <ReferenceLine
                      y={startingBankroll}
                      stroke="currentColor"
                      strokeDasharray="4 4"
                      label={{ value: t('simulator.startLine'), fontSize: 10, position: 'insideTopRight' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="bankroll"
                      stroke={totalProfit >= 0 ? '#22c55e' : '#ef4444'}
                      strokeWidth={2}
                      fill="url(#csTrackerGradient)"
                      dot={{ r: 3, fill: totalProfit >= 0 ? '#22c55e' : '#ef4444', strokeWidth: 0 }}
                      activeDot={{ r: 5, strokeWidth: 0 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-48 flex items-center justify-center text-content/30 text-sm">
                  {t('tracker.chartEmpty')}
                </div>
              )}
            </div>
          </section>

          {/* ── Section C: Personal Records ── */}
          {sessionCount > 0 && <PersonalRecordsSection />}

          {/* ── Section E: Highlights ── */}
          {sessionCount > 0 && (
            <section data-testid="additional-stats">
              <h2 className="text-lg font-semibold text-content mb-3">{t('tracker.highlights')}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Best Session */}
                <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-4 text-center"
                  style={{ boxShadow: bestSession ? profitGlow(bestSession.profit) : 'none' }}>
                  <p className="text-xs text-content/50 mb-1 inline-flex items-center gap-1.5"><Trophy size={13} className="text-gold/80" aria-hidden />{t('tracker.bestSession')}</p>
                  {bestSession && (
                    <>
                      <p className={`text-xl font-bold tabular-nums ${bestSession.profit >= 0 ? 'text-green-400' : 'text-red-400'}`} data-testid="best-session-result">
                        {fmtDollar(bestSession.profit, true)}
                      </p>
                      <p className="text-xs text-content/50">{t('tracker.gradeShort', { grade: bestSession.grade, pct: bestSession.overallScore.toFixed(0) })}</p>
                      <p className="text-xs text-content/40">{fmtDate(bestSession.date)}</p>
                    </>
                  )}
                </div>

                {/* Worst Session */}
                <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-4 text-center"
                  style={{ boxShadow: worstSession ? profitGlow(worstSession.profit) : 'none' }}>
                  <p className="text-xs text-content/50 mb-1 inline-flex items-center gap-1.5"><TrendingDown size={13} className="text-gold/80" aria-hidden />{t('tracker.worstSession')}</p>
                  {worstSession && (
                    <>
                      <p className={`text-xl font-bold tabular-nums ${worstSession.profit >= 0 ? 'text-green-400' : 'text-red-400'}`} data-testid="worst-session-result">
                        {fmtDollar(worstSession.profit, true)}
                      </p>
                      <p className="text-xs text-content/50">{t('tracker.gradeShort', { grade: worstSession.grade, pct: worstSession.overallScore.toFixed(0) })}</p>
                      <p className="text-xs text-content/40">{fmtDate(worstSession.date)}</p>
                    </>
                  )}
                </div>

                {/* Streaks */}
                <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-4 text-center">
                  <p className="text-xs text-content/50 mb-1 inline-flex items-center gap-1.5"><Flame size={13} className="text-gold/80" aria-hidden />{t('tracker.streaks')}</p>
                  <div className="flex justify-center gap-4 mt-1">
                    <div>
                      <p className="text-xl font-bold text-green-400" data-testid="winning-streak">{winningStreak}</p>
                      <p className="text-[0.6875rem] text-content/40">{t('tracker.win')}</p>
                    </div>
                    <div>
                      <p className="text-xl font-bold text-red-400" data-testid="losing-streak">{losingStreak}</p>
                      <p className="text-[0.6875rem] text-content/40">{t('tracker.loss')}</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

      
        </div>
        <div className="min-w-0 xl:sticky xl:top-0" data-testid="session-column">
    {/* ── Section D: Session List ── */}
          <section data-testid="session-section">
            <h2 className="text-lg font-semibold text-content mb-3">{t('tracker.sessions')}</h2>

            {sortedSessions.length > 0 ? (
              <div className="space-y-2 xl:max-h-[calc(100dvh-14rem)] xl:overflow-y-auto xl:pr-1" data-testid="session-list">
                {sortedSessions.map(session => (
                  <SessionRow
                    key={session.id}
                    session={session}
                    confirmDeleteId={confirmDeleteId}
                    onDelete={handleDelete}
                    onConfirmDelete={setConfirmDeleteId}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center text-content/30 text-sm py-8" data-testid="empty-sessions">
                {t('tracker.listEmpty')}
              </div>
            )}
          </section>

      
        </div>
      </div>

      {/* Bottom padding */}
      <div className="pb-8" />
    </div>
  )
}

// ── Session Row Component ────────────────────────────────────────────

function SessionRow({
  session,
  confirmDeleteId,
  onDelete,
  onConfirmDelete,
}: {
  session: TrackedCasinoSession
  confirmDeleteId: string | null
  onDelete: (id: string) => void
  onConfirmDelete: (id: string | null) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-3" data-testid={`session-${session.id}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <span className="text-xs text-content/50 shrink-0">{fmtDate(session.date)}</span>
          <span className="text-xs text-content/40 shrink-0">{t('tracker.deckMin', { decks: session.config.numDecks, count: session.config.numDecks, min: `$${session.config.minBet}` })}</span>
          <span className={`text-sm font-bold shrink-0 ${session.profit >= 0 ? 'text-green-400' : 'text-red-400'}`}>
            {fmtDollar(session.profit, true)}
          </span>
          <span className="text-xs text-content/40 shrink-0">{t('tracker.nHands', { n: session.handsPlayed, count: session.handsPlayed })}</span>
          <span className={`text-sm font-bold shrink-0 ${gradeColor(session.grade)}`}>
            {session.grade}
          </span>
        </div>
        <div className="flex items-center gap-2 ml-2 shrink-0">
          {confirmDeleteId === session.id ? (
            <div className="flex items-center gap-2">
              {/* Deleting hides the entry on every device (settings.table_history_hidden);
                  the training session behind it keeps counting for stats, XP and the plan. */}
              <span className="text-[11px] text-content/45 max-sm:hidden" data-testid={`delete-hint-${session.id}`}>
                {t('tracker.deleteHint')}
              </span>
              <button
                onClick={() => onDelete(session.id)}
                data-testid={`confirm-delete-${session.id}`}
                className="text-xs text-red-400 hover:text-red-300 cursor-pointer font-semibold"
              >
                {t('common.confirm')}
              </button>
              <button
                onClick={() => onConfirmDelete(null)}
                className="text-xs text-content/40 hover:text-content cursor-pointer"
              >
                {t('common.cancel')}
              </button>
            </div>
          ) : (
            <button
              onClick={() => onConfirmDelete(session.id)}
              data-testid={`delete-${session.id}`}
              aria-label={t('sim.deleteSession')}
              title={t('sim.deleteSession')}
              className="grid place-items-center w-10 h-10 -my-2 rounded-lg text-content/45 hover:text-red-400 hover:bg-contrast/5 transition-colors cursor-pointer"
            >
              <Trash2 size={15} aria-hidden />
            </button>
          )}
        </div>
      </div>
      <div className="flex gap-3 mt-1 text-xs text-content/40">
        <span>{t('tracker.playPct', { pct: session.playAccuracy.toFixed(0) })}</span>
        <span>{t('tracker.betPct', { pct: session.betAccuracy.toFixed(0) })}</span>
        <span>{t('tracker.countPct', { pct: session.countAccuracy.toFixed(0) })}</span>
        <span className="ml-auto">{fmtDuration(session.duration)}</span>
      </div>
    </div>
  )
}

// ── Personal Records Component ────────────────────────────────────

function PersonalRecordsSection() {
  const { t } = useTranslation()
  const records = useCasinoSessionTrackerStore(s => s.getPersonalRecords)()
  const winRate = useCasinoSessionTrackerStore(s => s.getWinRate)()
  const sessionCount = useCasinoSessionTrackerStore(s => s.getSessionCount)()

  const cards: { label: string; testId: string; icon: LucideIcon; value: string; sub?: string; glow?: string }[] = [
    {
      label: t('tracker.bestSession'),
      testId: 'record-best-session',
      icon: Trophy,
      value: records.bestSession ? fmtDollar(records.bestSession.profit, true) : '\u2014',
      sub: records.bestSession ? fmtDate(records.bestSession.date) : undefined,
      glow: records.bestSession && records.bestSession.profit > 0
        ? '0 0 20px rgba(34, 197, 94, 0.25), 0 0 40px rgba(34, 197, 94, 0.08)' : undefined,
    },
    {
      label: t('tracker.worstSession'),
      testId: 'record-worst-session',
      icon: TrendingDown,
      value: records.worstSession ? fmtDollar(records.worstSession.profit, true) : '\u2014',
      sub: records.worstSession ? fmtDate(records.worstSession.date) : undefined,
      glow: records.worstSession && records.worstSession.profit < 0
        ? '0 0 20px rgba(239, 68, 68, 0.2), 0 0 40px rgba(239, 68, 68, 0.05)' : undefined,
    },
    {
      label: t('tracker.winStreak'),
      testId: 'record-win-streak',
      icon: Flame,
      value: records.longestWinStreak > 0 ? t('tracker.nSessions', { n: records.longestWinStreak, count: records.longestWinStreak }) : '\u2014',
    },
    {
      label: t('tracker.bestScore'),
      testId: 'record-best-score',
      icon: Target,
      value: records.bestScore ? `${trackerPercent(records.bestScore.overallScore / 100)} (${records.bestScore.grade})` : '\u2014',
      sub: records.bestScore ? fmtDate(records.bestScore.date) : undefined,
    },
    {
      label: t('tracker.peakBankroll'),
      testId: 'record-peak-bankroll',
      icon: TrendingUp,
      value: records.highestBankroll > 0 ? fmtDollar(records.highestBankroll) : '\u2014',
    },
    {
      label: t('tracker.mostHands'),
      testId: 'record-most-hands',
      icon: Layers,
      value: records.longestSession ? t('tracker.nHands', { n: records.longestSession.handsPlayed, count: records.longestSession.handsPlayed }) : '\u2014',
      sub: records.longestSession ? fmtDate(records.longestSession.date) : undefined,
    },
    {
      label: t('tracker.bestGrade'),
      testId: 'record-best-grade',
      icon: GraduationCap,
      value: records.bestGrade || '\u2014',
    },
    {
      label: t('tracker.winRate'),
      testId: 'record-win-rate',
      icon: Check,
      value: sessionCount > 0 ? trackerPercent(winRate) : '\u2014',
    },
  ]

  return (
    <section data-testid="personal-records">
      <h2 className="text-lg font-semibold text-content mb-3 flex items-center gap-2">
        <Trophy size={18} className="text-gold" aria-hidden />
        {t('tracker.personalRecords')}
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {cards.map(card => (
          <div
            key={card.testId}
            data-testid={card.testId}
            className="bg-contrast/5 border border-contrast/10 rounded-xl p-3 text-center transition-shadow"
            style={{ boxShadow: card.glow ?? 'none' }}
          >
            <p className="text-xs text-content/50 mb-1 inline-flex items-center justify-center gap-1.5">
              <card.icon size={13} className="shrink-0 text-gold/80" aria-hidden />
              {card.label}
            </p>
            <p className={`text-lg font-bold ${
              card.testId === 'record-best-session' && records.bestSession && records.bestSession.profit > 0 ? 'text-green-400' :
              card.testId === 'record-worst-session' && records.worstSession && records.worstSession.profit < 0 ? 'text-red-400' :
              'text-content'
            }`}>
              {card.value}
            </p>
            {card.sub && (
              <p className="text-[0.6875rem] leading-snug text-content/45 mt-0.5 break-words">{card.sub}</p>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
