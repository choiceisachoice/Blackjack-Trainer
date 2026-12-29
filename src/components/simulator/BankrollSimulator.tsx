import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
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
  ArrowRight, Clock, Coins, Flame, Landmark, LineChart, MapPin, Pencil, Plus, Timer, Trash2,
  TrendingDown, TrendingUp, Trophy, Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useBankrollTrackerStore, type TrackedSession } from '../../store/bankroll-tracker-store'
import { Input } from '../common/ui'
import { TrackerIntro } from './TrackerIntro'
import { axisDollars, introDollars, trackerDollars, trackerHours, trackerPercent } from './tracker-format'

// ── Helpers ─────────────────────────────────────────────────────────

function fmtDollar(n: number, showSign = false): string {
  return trackerDollars(n, { signed: showSign })
}

/** A stored session date ("2026-03-20") as a short date in the reader's language. */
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

/** The starting bankroll the first screen offers. Plain digits: a number input reads them in every language. */
const DEFAULT_BANKROLL = '10000'

/**
 * A day a few days back, short, in the reader's language — for the example
 * rows of the first screen, so they read like recent entries.
 *
 * @param daysAgo - How many days before today
 */
function sampleDay(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86_400_000)
  return d.toLocaleDateString(activeLocale(), { month: 'short', day: 'numeric' })
}

function todayString(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ── Chart types ─────────────────────────────────────────────────────

/** One point of the bankroll curve, as the chart and its tooltip read it. */
export interface ChartDataPoint {
  label: string
  /**
   * The chart's origin, before the first session. It has no date: it used to
   * carry the translated word "Start" in `date`, which only the English and
   * German spelling survived — "Départ" was parsed as a date and the tooltip
   * read "Invalid Date".
   */
  isStart: boolean
  date: string
  bankroll: number
  casino: string
  result: number
}

// ── Custom Tooltip ──────────────────────────────────────────────────

/**
 * The bankroll chart's tooltip: the date (or "Start" for the origin), the
 * casino, the session's result and the bankroll after it.
 */
export function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: ChartDataPoint }> }) {
  const { t } = useTranslation()
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="bg-casino-bg border border-contrast/20 rounded-lg p-3 text-sm shadow-lg">
      <p className="text-content/70 text-xs" data-testid="chart-tooltip-date">{d.isStart ? t('tracker.start') : fmtDate(d.date)}</p>
      {d.casino && <p className="text-content font-medium">{d.casino}</p>}
      {d.result !== 0 && (
        <p className={d.result > 0 ? 'text-green-400' : 'text-red-400'}>
          {fmtDollar(d.result, true)}
        </p>
      )}
      <p className="text-content font-bold mt-1">{t('sim.bankrollAt', { v: fmtDollar(d.bankroll) })}</p>
    </div>
  )
}

// ── Component ───────────────────────────────────────────────────────

export function BankrollSimulator() {
  const { t } = useTranslation()
  const sessions = useBankrollTrackerStore(s => s.sessions)
  const startingBankroll = useBankrollTrackerStore(s => s.startingBankroll)
  const addSession = useBankrollTrackerStore(s => s.addSession)
  const editSession = useBankrollTrackerStore(s => s.editSession)
  const deleteSession = useBankrollTrackerStore(s => s.deleteSession)
  const setStartingBankroll = useBankrollTrackerStore(s => s.setStartingBankroll)
  const getCurrentBankroll = useBankrollTrackerStore(s => s.getCurrentBankroll)
  const getTotalProfit = useBankrollTrackerStore(s => s.getTotalProfit)
  const getTotalHours = useBankrollTrackerStore(s => s.getTotalHours)
  const getWinRate = useBankrollTrackerStore(s => s.getWinRate)
  const getAvgPerHour = useBankrollTrackerStore(s => s.getAvgPerHour)
  const getSessionCount = useBankrollTrackerStore(s => s.getSessionCount)

  // ── Onboarding state ──
  // Prefilled: the field is the one thing between a newcomer and the log,
  // and an empty field behind a disabled button read as a wall.
  const [onboardingBankroll, setOnboardingBankroll] = useState(DEFAULT_BANKROLL)
  const isOnboarding = startingBankroll === 0 && sessions.length === 0

  // ── Form state ──
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formDate, setFormDate] = useState(todayString())
  const [formCasino, setFormCasino] = useState('')
  const [formAmount, setFormAmount] = useState('')
  const [formIsWin, setFormIsWin] = useState(true)
  const [formHours, setFormHours] = useState('3')
  const [formNotes, setFormNotes] = useState('')
  const [showCasinoDropdown, setShowCasinoDropdown] = useState(false)
  const casinoInputRef = useRef<HTMLLabelElement>(null)

  // ── Delete confirmation ──
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  // ── Edit starting bankroll inline ──
  const [isEditingStart, setIsEditingStart] = useState(false)
  const [editStartValue, setEditStartValue] = useState('')

  // ── Computed values ──
  const currentBankroll = getCurrentBankroll()
  const totalProfit = getTotalProfit()
  const totalHours = getTotalHours()
  const winRate = getWinRate()
  const avgPerHour = getAvgPerHour()
  const sessionCount = getSessionCount()
  const roi = startingBankroll > 0 ? totalProfit / startingBankroll : 0

  // ── Casino autocomplete ──
  const uniqueCasinos = useMemo(() => {
    const names = new Set(sessions.map(s => s.casino).filter(Boolean))
    return [...names].sort()
  }, [sessions])

  const filteredCasinos = useMemo(() => {
    if (!formCasino) return uniqueCasinos
    return uniqueCasinos.filter(c => c.toLowerCase().includes(formCasino.toLowerCase()))
  }, [formCasino, uniqueCasinos])

  // Close casino dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (casinoInputRef.current && !casinoInputRef.current.contains(e.target as Node)) {
        setShowCasinoDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  // ── Chart data ──
  const chartData = useMemo((): ChartDataPoint[] => {
    const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    const data: ChartDataPoint[] = [
      { label: t('tracker.start'), isStart: true, date: '', bankroll: startingBankroll, casino: '', result: 0 },
    ]
    sorted.forEach((session, i) => {
      const prevBankroll = data[i].bankroll
      data.push({
        label: `#${i + 1}`,
        isStart: false,
        date: session.date,
        bankroll: prevBankroll + session.result,
        casino: session.casino,
        result: session.result,
      })
    })
    return data
    // `t` is a dependency because the chart's origin point is labelled
    // "Start" — without it the axis keeps the previous language.
  }, [sessions, startingBankroll, t])

  // ── Session list (newest first) ──
  const sortedSessions = useMemo(() =>
    [...sessions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [sessions],
  )

  // ── Form handlers ──
  const resetForm = useCallback(() => {
    setFormDate(todayString())
    setFormCasino('')
    setFormAmount('')
    setFormIsWin(true)
    setFormHours('3')
    setFormNotes('')
    setEditingId(null)
    setShowForm(false)
  }, [])

  const openAddForm = useCallback(() => {
    resetForm()
    setShowForm(true)
  }, [resetForm])

  const openEditForm = useCallback((session: TrackedSession) => {
    setEditingId(session.id)
    setFormDate(session.date)
    setFormCasino(session.casino)
    setFormAmount(String(Math.abs(session.result)))
    setFormIsWin(session.result >= 0)
    setFormHours(String(session.hoursPlayed))
    setFormNotes(session.notes)
    setShowForm(true)
  }, [])

  const handleSave = useCallback(() => {
    const amount = parseFloat(formAmount)
    if (isNaN(amount) || amount < 0) return
    const hours = parseFloat(formHours)
    if (isNaN(hours) || hours <= 0) return

    const result = formIsWin ? amount : -amount
    const sessionData = {
      date: formDate,
      // No name is stored as none: the placeholder is put in where the record
      // is shown, in the language of the day, and is not a casino of its own.
      casino: formCasino.trim(),
      result,
      hoursPlayed: hours,
      notes: formNotes.trim(),
    }

    if (editingId) {
      editSession(editingId, sessionData)
    } else {
      addSession(sessionData)
    }
    resetForm()
  }, [formDate, formCasino, formAmount, formIsWin, formHours, formNotes, editingId, addSession, editSession, resetForm])

  const handleDelete = useCallback((id: string) => {
    deleteSession(id)
    setConfirmDeleteId(null)
  }, [deleteSession])

  const handleStartTracking = useCallback(() => {
    const amount = parseFloat(onboardingBankroll)
    if (isNaN(amount) || amount <= 0) return
    setStartingBankroll(amount)
  }, [onboardingBankroll, setStartingBankroll])

  // ── First screen: nothing logged yet ──
  if (isOnboarding) {
    const amount = parseFloat(onboardingBankroll)
    const valid = !isNaN(amount) && amount > 0
    return (
      <TrackerIntro
        testId="bankroll-tracker"
        icon={Wallet}
        kicker={t('sim.title')}
        title={t('sim.intro.title')}
        body={t('sim.intro.body')}
        points={[
          { icon: LineChart, text: t('sim.intro.point1') },
          { icon: Clock, text: t('sim.intro.point2') },
          { icon: MapPin, text: t('sim.intro.point3') },
        ]}
        sample={{
          stats: [
            { label: t('tracker.sessions'), value: '10' },
            { label: t('tracker.winRate'), value: trackerPercent(0.6), tone: 'up' },
            { label: t('sim.perHour'), value: introDollars(47, true), tone: 'up' },
          ],
          curve: [5000, 5350, 4930, 5540, 5390, 6270, 5970, 6210, 6730, 6120, 6520],
          rows: [
            { primary: `${sampleDay(4)} · ${t('sim.intro.venue1')}`, secondary: t('sim.hoursShort', { n: trackerHours(3) }), amount: 400 },
            { primary: `${sampleDay(11)} · ${t('sim.intro.venue2')}`, secondary: t('sim.hoursShort', { n: trackerHours(2) }), amount: -610 },
            { primary: `${sampleDay(17)} · ${t('sim.intro.venue1')}`, secondary: t('sim.hoursShort', { n: trackerHours(4) }), amount: 520 },
          ],
        }}
      >
        <form
          className="flex flex-col gap-2 max-w-md"
          onSubmit={e => { e.preventDefault(); handleStartTracking() }}
        >
          <label htmlFor="onboarding-bankroll" className="text-sm font-medium text-content/75">{t('tracker.startingBankroll')}</label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-content/45">$</span>
              <Input
                id="onboarding-bankroll"
                type="number"
                inputMode="decimal"
                min="1"
                value={onboardingBankroll}
                onChange={e => setOnboardingBankroll(e.target.value)}
                placeholder={exampleBankroll()}
                data-testid="onboarding-bankroll-input"
                className="w-full h-12 pl-8 pr-3 rounded-xl text-lg tabular-nums"
              />
            </div>
            <button
              type="submit"
              data-testid="start-tracking-btn"
              disabled={!valid}
              className="lift-glow h-12 px-6 rounded-xl inline-flex items-center justify-center gap-2 text-base font-bold text-on-gold whitespace-nowrap
                bg-gradient-to-b from-gold-bright to-gold border border-gold/50 shadow-[0_10px_30px_-12px_var(--color-gold)] cursor-pointer
                disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {t('sim.intro.start')} <ArrowRight size={17} aria-hidden />
            </button>
          </div>
          <p className="text-xs text-content/45">{t('sim.intro.note')}</p>
        </form>
      </TrackerIntro>
    )
  }

  // ── Main Tracker View ──
  const winRateTone = winRate > 0.55 ? 'text-green-400' : winRate >= 0.45 ? 'text-yellow-400' : 'text-red-400'
  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 lg:px-8 space-y-6" data-testid="bankroll-tracker">
      {/* Header */}
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-gold-gradient">{t('sim.title')}</h1>
        <p className="text-sm text-content/50">{t('sim.sub')}</p>
      </div>

      {/* Wide, the log is a dashboard: the figures, the curve and the records
          on the left, the sessions beside them — it used to be one 1,900px-wide
          stack, every row a date on the far left and a bin on the far right.
          Three children in reading order for a phone — figures, sessions,
          then curve and records — so adding a session, the one thing done
          here every visit, is not 1,700px down the page. Wide, the sessions
          take the second column beside both of the others. */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] xl:grid-rows-[auto_1fr] xl:items-start">
        {/* ── Section A: Overview ── */}
        <section className="min-w-0 xl:col-start-1 xl:row-start-1" data-testid="overview-section">
          <div className="text-center mb-4">
            <p className="text-xs text-content/40 mb-1">{t('tracker.currentBankroll')}</p>
            <p className={`text-4xl font-bold tabular-nums ${currentBankroll >= startingBankroll ? 'text-green-400' : 'text-red-400'}`}
              data-testid="current-bankroll">
              {fmtDollar(currentBankroll)}
            </p>
            <div className="text-sm text-content/50 mt-1 flex items-center justify-center gap-x-3 gap-y-1 flex-wrap" data-testid="overview-summary">
              {isEditingStart ? (
                <span className="inline-flex items-center gap-1.5">
                  <span>{t('tracker.startingPrefix')} $</span>
                  <Input
                    type="number"
                    value={editStartValue}
                    onChange={e => setEditStartValue(e.target.value)}
                    data-testid="edit-starting-input"
                    aria-label={t('tracker.editStarting')}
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
                    className="inline-flex items-center min-h-10 px-1 text-xs text-green-400 hover:text-green-300 cursor-pointer font-semibold"
                  >
                    {t('tracker.save')}
                  </button>
                  <button
                    onClick={() => setIsEditingStart(false)}
                    data-testid="cancel-starting-btn"
                    className="inline-flex items-center min-h-10 px-1 text-xs text-content/40 hover:text-content cursor-pointer"
                  >
                    {t('common.cancel')}
                  </button>
                </span>
              ) : (
                <span className="inline-flex items-center">
                  {t('tracker.startingPrefix')} {fmtDollar(startingBankroll)}
                  <button
                    onClick={() => { setEditStartValue(String(startingBankroll)); setIsEditingStart(true) }}
                    data-testid="edit-starting-btn"
                    className="grid place-items-center w-10 h-10 -my-2 -mr-2 rounded-lg text-content/40 hover:text-gold cursor-pointer transition-colors"
                    title={t('tracker.editStarting')}
                    aria-label={t('tracker.editStarting')}
                  >
                    <Pencil size={14} aria-hidden />
                  </button>
                </span>
              )}
              <span>
                {t('tracker.profit')} <span className={`tabular-nums ${totalProfit >= 0 ? 'text-green-400' : 'text-red-400'}`}>{fmtDollar(totalProfit, true)}</span>
              </span>
              <span>
                {t('sim.roi')} <span className={`tabular-nums ${roi >= 0 ? 'text-green-400' : 'text-red-400'}`}>{trackerPercent(roi, { digits: 1, signed: true })}</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" data-testid="stat-cards">
            {/* Sessions */}
            <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-3 text-center">
              <p className="text-xs text-content/50">{t('tracker.sessions')}</p>
              <p className="text-xl font-bold text-content tabular-nums" data-testid="stat-sessions">{sessionCount.toLocaleString(activeLocale())}</p>
            </div>

            {/* Win Rate */}
            <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-3 text-center transition-shadow"
              style={{ boxShadow: sessionCount > 0 ? winRateGlow(winRate) : 'none' }}>
              <p className="text-xs text-content/50">{t('tracker.winRate')}</p>
              <p className={`text-xl font-bold tabular-nums ${winRateTone}`} data-testid="stat-winrate">
                {sessionCount > 0 ? trackerPercent(winRate) : '—'}
              </p>
            </div>

            {/* $/hr */}
            <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-3 text-center transition-shadow"
              style={{ boxShadow: sessionCount > 0 ? profitGlow(avgPerHour) : 'none' }}>
              <p className="text-xs text-content/50">{t('sim.perHour')}</p>
              <p className={`text-xl font-bold tabular-nums ${avgPerHour >= 0 ? 'text-green-400' : 'text-red-400'}`}
                data-testid="stat-per-hour">
                {sessionCount > 0 ? trackerDollars(avgPerHour, { digits: 2 }) : '—'}
              </p>
            </div>

            {/* Total Hours */}
            <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-3 text-center">
              <p className="text-xs text-content/50">{t('sim.hours')}</p>
              <p className="text-xl font-bold text-content tabular-nums" data-testid="stat-hours">
                {totalHours > 0 ? t('sim.hoursShort', { n: trackerHours(totalHours) }) : '—'}
              </p>
            </div>
          </div>
          {/* The rate is what happened, not what to expect; it stood here to the cent without a word. */}
          {sessionCount > 0 && <p className="mt-3 text-center text-xs text-content/50" data-testid="rate-note">{t('sim.rateNote')}</p>}
        </section>

        {/* ── Section C: Session List + Form ── */}
        <div className="min-w-0 xl:col-start-2 xl:row-start-1 xl:row-span-2 xl:sticky xl:top-0" data-testid="session-column">
          <section data-testid="session-section">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="text-lg font-semibold text-content">{t('sim.sessionsHeading')}</h2>
              {!showForm && (
                <button
                  onClick={openAddForm}
                  data-testid="add-session-btn"
                  className="min-h-10 px-4 py-2 rounded-xl bg-gold text-on-gold font-semibold text-sm whitespace-nowrap hover:bg-gold/90 transition-all cursor-pointer"
                >
                  {t('sim.addSession')}
                </button>
              )}
            </div>

            {/* ── Session Form ── */}
            {showForm && (
              <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-4 mb-4" data-testid="session-form">
                <h3 className="text-sm font-semibold text-content mb-3 inline-flex items-center gap-1.5">
                  {!editingId && <Plus size={15} aria-hidden />}
                  {editingId ? t('simulator.editSession') : t('simulator.newSession')}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Date */}
                  <label className="block min-w-0">
                    <span className="text-xs text-content/60">{t('sim.date')}</span>
                    <Input
                      type="date"
                      value={formDate}
                      onChange={e => setFormDate(e.target.value)}
                      data-testid="form-date"
                      className="w-full mt-1"
                    />
                  </label>

                  {/* Casino */}
                  <label className="block relative min-w-0" ref={casinoInputRef}>
                    <span className="text-xs text-content/60">{t('sim.casino')}</span>
                    <Input
                      type="text"
                      value={formCasino}
                      onChange={e => { setFormCasino(e.target.value); setShowCasinoDropdown(true) }}
                      onFocus={() => setShowCasinoDropdown(true)}
                      placeholder={t('sim.casinoPlaceholder')}
                      data-testid="form-casino"
                      className="w-full mt-1"
                    />
                    {showCasinoDropdown && filteredCasinos.length > 0 && (
                      <div className="absolute z-10 w-full mt-1 bg-casino-bg border border-contrast/20 rounded-lg shadow-lg max-h-32 overflow-y-auto"
                        data-testid="casino-dropdown">
                        {filteredCasinos.map(name => (
                          <button
                            key={name}
                            onClick={() => { setFormCasino(name); setShowCasinoDropdown(false) }}
                            className="w-full text-left px-3 py-2 text-sm text-content/70 hover:bg-contrast/10 cursor-pointer"
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    )}
                  </label>

                  {/* Result. The whole row, with the amount free to drop under
                      the two buttons: beside them in half a row it was 46px
                      wide — six pixels for the digits of the one figure the
                      form exists for. */}
                  <div className="sm:col-span-2 min-w-0">
                    <span className="text-xs text-content/60 block">{t('sim.result')}</span>
                    <div className="flex flex-wrap gap-2 mt-1">
                      <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('sim.result')}>
                        <button
                          type="button"
                          onClick={() => setFormIsWin(true)}
                          data-testid="form-win-btn"
                          aria-pressed={formIsWin}
                          className={`min-h-10 px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
                            formIsWin
                              ? 'bg-green-500/20 border border-green-500/50 text-green-400'
                              : 'bg-contrast/5 border border-contrast/20 text-content/50'
                          }`}
                        >
                          {t('sim.winPlus')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormIsWin(false)}
                          data-testid="form-loss-btn"
                          aria-pressed={!formIsWin}
                          className={`min-h-10 px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
                            !formIsWin
                              ? 'bg-red-500/20 border border-red-500/50 text-red-400'
                              : 'bg-contrast/5 border border-contrast/20 text-content/50'
                          }`}
                        >
                          {t('sim.loss')} -
                        </button>
                      </div>
                      <div className="relative flex-1 min-w-[9rem]">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-content/40">$</span>
                        <Input
                          type="number"
                          inputMode="decimal"
                          value={formAmount}
                          onChange={e => setFormAmount(e.target.value)}
                          placeholder="0"
                          min="0"
                          aria-label={t('sim.result')}
                          data-testid="form-amount"
                          className={`w-full min-h-10 pl-7 pr-3 tabular-nums ${
                            formIsWin
                              ? 'border-green-500/30 focus:border-green-500/60'
                              : 'border-red-500/30 focus:border-red-500/60'
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Hours */}
                  <label className="block min-w-0">
                    <span className="text-xs text-content/60">{t('sim.hoursPlayed')}</span>
                    <Input
                      type="number"
                      inputMode="decimal"
                      value={formHours}
                      onChange={e => setFormHours(e.target.value)}
                      min="0.5"
                      step="0.5"
                      data-testid="form-hours"
                      className="w-full mt-1"
                    />
                  </label>

                  {/* Notes — the field's own box, like every other: it had no
                      border, ground or padding and read as loose text. */}
                  <label className="block sm:col-span-2 min-w-0">
                    <span className="text-xs text-content/60 block">{t('sim.notes')}</span>
                    <textarea
                      value={formNotes}
                      onChange={e => setFormNotes(e.target.value)}
                      placeholder={t('sim.notesPlaceholder')}
                      rows={2}
                      data-testid="form-notes"
                      className="w-full mt-1 resize-none px-3 py-2 rounded-lg bg-input-bg border border-contrast/20 text-content text-sm
                        transition-colors duration-150 placeholder:text-content/30 hover:border-gold/40 focus:border-gold/60"
                    />
                  </label>
                </div>

                <div className="flex justify-end gap-3 mt-4">
                  <button
                    onClick={resetForm}
                    data-testid="form-cancel"
                    className="min-h-10 px-4 py-2 rounded-lg text-sm text-content/60 hover:text-content transition-colors cursor-pointer"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    onClick={handleSave}
                    data-testid="form-save"
                    disabled={!formAmount || parseFloat(formAmount) < 0 || !formHours || parseFloat(formHours) <= 0}
                    className="min-h-10 px-6 py-2 rounded-lg bg-gold text-on-gold font-semibold text-sm hover:bg-gold/90 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {editingId ? t('simulator.saveChanges') : t('simulator.saveSession')}
                  </button>
                </div>
              </div>
            )}

            {/* ── Session List ── */}
            {sortedSessions.length > 0 ? (
              <div className="space-y-2 max-h-[30rem] overflow-y-auto pr-1 xl:max-h-[calc(100dvh-14rem)]" data-testid="session-list">
                {sortedSessions.map(session => (
                  // Two lines: where and how much, then when and how long with
                  // the two actions. On one line the casino got what was left
                  // — "Gran…", "Cas…", "Swis…" on a phone.
                  <div key={session.id} className="bg-contrast/5 border border-contrast/10 rounded-xl pl-3 pr-1.5 py-2" data-testid={`session-${session.id}`}>
                    <div className="flex items-start justify-between gap-3 pr-1.5">
                      <span className="min-w-0 text-sm font-medium text-content break-words" data-testid={`session-casino-${session.id}`}>{session.casino || t('simulator.unknownVenue')}</span>
                      <span className={`text-sm font-bold tabular-nums shrink-0 ${session.result >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        {fmtDollar(session.result, true)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 text-xs text-content/50">
                        {fmtDate(session.date)}
                        <span aria-hidden> · </span>
                        {t('sim.hoursShort', { n: trackerHours(session.hoursPlayed) })}
                      </span>
                      <div className="flex items-center shrink-0">
                        {confirmDeleteId === session.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleDelete(session.id)}
                              data-testid={`confirm-delete-${session.id}`}
                              className="min-h-10 px-2 text-xs text-red-400 hover:text-red-300 cursor-pointer font-semibold"
                            >
                              {t('common.confirm')}
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-10 px-2 text-xs text-content/50 hover:text-content cursor-pointer"
                            >
                              {t('common.cancel')}
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              onClick={() => openEditForm(session)}
                              data-testid={`edit-${session.id}`}
                              aria-label={t('common.edit')}
                              title={t('common.edit')}
                              className="grid place-items-center w-10 h-10 rounded-lg text-content/45 hover:text-gold hover:bg-contrast/5 transition-colors cursor-pointer"
                            >
                              <Pencil size={15} aria-hidden />
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(session.id)}
                              data-testid={`delete-${session.id}`}
                              aria-label={t('sim.deleteSession')}
                              title={t('sim.deleteSession')}
                              className="grid place-items-center w-10 h-10 rounded-lg text-content/45 hover:text-red-400 hover:bg-contrast/5 transition-colors cursor-pointer"
                            >
                              <Trash2 size={15} aria-hidden />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {session.notes && (
                      <p className="text-xs text-content/45 pr-1.5 pb-1 line-clamp-2 break-words">{session.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center text-content/30 text-sm py-8" data-testid="empty-sessions">
                {t('sim.emptySessions')}
              </div>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-6 xl:col-start-1 xl:row-start-2">
          {/* ── Section B: Chart ── */}
          <section data-testid="chart-section">
            <h2 className="text-lg font-semibold text-content mb-3">{t('tracker.bankrollHistory')}</h2>
            <div className="bg-contrast/5 border border-contrast/10 rounded-xl p-4">
              {sessions.length > 0 ? (
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={chartData} margin={{ top: 5, right: 10, bottom: 5, left: 10 }}>
                    <defs>
                      <linearGradient id="bankrollGradient" x1="0" y1="0" x2="0" y2="1">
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
                      fill="url(#bankrollGradient)"
                      dot={{ r: 3, fill: totalProfit >= 0 ? '#22c55e' : '#ef4444', strokeWidth: 0 }}
                      activeDot={{ r: 5, strokeWidth: 0 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-48 flex items-center justify-center text-content/30 text-sm">
                  {t('sim.chartEmpty')}
                </div>
              )}
            </div>
          </section>

          {/* ── Section B2: Personal Records ── */}
          {sessionCount > 0 && <PersonalRecordsSection />}
        </div>
      </div>

      {/* Bottom padding */}
      <div className="pb-8" />
    </div>
  )
}

// ── Personal Records Component ────────────────────────────────────

/** One tile of the records grid. */
interface RecordCard {
  testId: string
  /** Test id of the figure itself, where a test reads it. */
  valueTestId?: string
  label: string
  icon: LucideIcon
  value: string
  /** Lines under the figure: where, then when. Each wraps rather than being cut. */
  sub?: string[]
  /** Colours the figure by its sign; a count or a name stays plain. */
  amount?: number
}

const GAIN_GLOW = '0 0 20px rgba(34, 197, 94, 0.25), 0 0 40px rgba(34, 197, 94, 0.08)'
const LOSS_GLOW = '0 0 20px rgba(239, 68, 68, 0.2), 0 0 40px rgba(239, 68, 68, 0.05)'

/**
 * The log's records: best and worst session, both streaks, the longest
 * session, the peak, the best hourly rate and the best casino.
 *
 * One block. Best and worst session used to stand here and again in a
 * "Highlights" block directly below, the win rate here and in the figures at
 * the top; the streaks existed only in the second block and moved up. The
 * icons are drawn (an emoji is a different glyph on every device), and a
 * result is green or red by its sign, not by its title — a "worst session"
 * that was a win was printed red.
 */
function PersonalRecordsSection() {
  const { t } = useTranslation()
  const records = useBankrollTrackerStore(s => s.getPersonalRecords)()
  const whereWhen = (s: TrackedSession) => [s.casino || t('simulator.unknownVenue'), fmtDate(s.date)]
  const bestRate = records.bestHourlyRate ? records.bestHourlyRate.result / records.bestHourlyRate.hoursPlayed : null

  const cards: RecordCard[] = [
    {
      testId: 'best-session',
      valueTestId: 'best-session-result',
      label: t('tracker.bestSession'),
      icon: Trophy,
      value: records.bestSession ? fmtDollar(records.bestSession.result, true) : '—',
      sub: records.bestSession ? whereWhen(records.bestSession) : undefined,
      amount: records.bestSession?.result,
    },
    {
      testId: 'worst-session',
      valueTestId: 'worst-session-result',
      label: t('tracker.worstSession'),
      icon: TrendingDown,
      value: records.worstSession ? fmtDollar(records.worstSession.result, true) : '—',
      sub: records.worstSession ? whereWhen(records.worstSession) : undefined,
      amount: records.worstSession?.result,
    },
    {
      testId: 'win-streak',
      valueTestId: 'winning-streak',
      label: t('tracker.winStreak'),
      icon: Flame,
      value: records.longestWinStreak > 0 ? t('sim.nSessions', { n: records.longestWinStreak, count: records.longestWinStreak }) : '—',
    },
    {
      testId: 'loss-streak',
      valueTestId: 'losing-streak',
      label: t('sim.lossStreak'),
      icon: TrendingDown,
      value: records.longestLossStreak > 0 ? t('sim.nSessions', { n: records.longestLossStreak, count: records.longestLossStreak }) : '—',
    },
    {
      testId: 'longest-session',
      label: t('sim.longestSession'),
      icon: Timer,
      value: records.longestSession ? t('sim.hoursShort', { n: trackerHours(records.longestSession.hoursPlayed) }) : '—',
      sub: records.longestSession ? whereWhen(records.longestSession) : undefined,
    },
    {
      testId: 'peak-bankroll',
      label: t('tracker.peakBankroll'),
      icon: TrendingUp,
      value: records.highestBankroll > 0 ? fmtDollar(records.highestBankroll) : '—',
    },
    {
      testId: 'best-$-hr',
      label: t('sim.bestPerHour'),
      icon: Coins,
      value: bestRate !== null ? t('sim.perHourSuffix', { v: fmtDollar(bestRate) }) : '—',
      sub: records.bestHourlyRate ? [fmtDate(records.bestHourlyRate.date)] : undefined,
    },
    {
      testId: 'best-casino',
      label: t('sim.bestCasino'),
      icon: Landmark,
      value: records.mostProfitableCasino ?? '—',
    },
  ]

  return (
    <section data-testid="personal-records">
      <h2 className="text-lg font-semibold text-content mb-3 flex items-center gap-2">
        <Trophy size={18} className="text-gold" aria-hidden />
        {t('tracker.personalRecords')}
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {cards.map(card => {
          const tone = card.amount === undefined || card.amount === 0 ? 'text-content' : card.amount > 0 ? 'text-green-400' : 'text-red-400'
          const glow = card.amount === undefined || card.amount === 0 ? 'none' : card.amount > 0 ? GAIN_GLOW : LOSS_GLOW
          return (
            <div
              key={card.testId}
              data-testid={`record-${card.testId}`}
              className="min-w-0 bg-contrast/5 border border-contrast/10 rounded-xl p-3 text-center transition-shadow"
              style={{ boxShadow: glow }}
            >
              <p className="text-xs text-content/50 mb-1 inline-flex items-center justify-center gap-1.5">
                <card.icon size={13} className="shrink-0 text-gold/80" aria-hidden />
                {card.label}
              </p>
              <p className={`text-lg font-bold tabular-nums break-words ${tone}`} data-testid={card.valueTestId}>
                {card.value}
              </p>
              {card.sub?.map(line => (
                <p key={line} className="text-[0.6875rem] leading-snug text-content/45 mt-0.5 break-words">{line}</p>
              ))}
            </div>
          )
        })}
      </div>
    </section>
  )
}
