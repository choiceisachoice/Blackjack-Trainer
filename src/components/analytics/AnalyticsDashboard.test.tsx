import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { AnalyticsDashboard } from './AnalyticsDashboard'
import { useStatsStore } from '../../store/stats-store'
import { useAppStore } from '../../store/app-store'
import type { TrainingSessionResult, LifetimeStats, SessionDetails } from '../../services/stats-types'
import { CountingSystemId } from '../../engine/counting/types'
import { CURRICULUM } from '../../services/curriculum'
import { goalStage } from '../../services/learner-profile'
import { setLocale } from '../../i18n'

type Locale = Parameters<typeof setLocale>[0]

/** No-op loadStats so mounting doesn't trigger async loading. */
const noopLoadStats = vi.fn().mockResolvedValue(undefined)

function makeSession(overrides: Partial<TrainingSessionResult> = {}): TrainingSessionResult {
  const details: SessionDetails = { type: 'speedDrill', cardsPerRound: 10, speedMs: 1000, rcErrors: [] }
  return {
    id: crypto.randomUUID(),
    mode: 'speedDrill',
    timestamp: new Date().toISOString(),
    countingSystem: CountingSystemId.HiLo,
    durationSeconds: 120,
    totalQuestions: 10,
    correctAnswers: 8,
    accuracy: 0.8,
    bestStreak: 5,
    details,
    ...overrides,
  }
}

const emptyLifetimeStats: LifetimeStats = {
  totalSessions: 0,
  totalQuestions: 0,
  totalCorrect: 0,
  totalPracticeSeconds: 0,
  overallAccuracy: 0,
  bestStreak: 0,
  byMode: {},
  dailyStats: [],
}

/** A history with something in it: the delete control is only offered then. */
const withData: LifetimeStats = { ...emptyLifetimeStats, totalSessions: 1 }

describe('AnalyticsDashboard', () => {
  beforeEach(() => {
    useStatsStore.setState({
      sessions: [],
      lifetimeStats: null,
      isLoading: false,
      loadStats: noopLoadStats,
    })
    noopLoadStats.mockClear()
    localStorage.clear()
  })

  it('renders the empty state when no sessions exist', () => {
    useStatsStore.setState({ lifetimeStats: emptyLifetimeStats })
    render(<AnalyticsDashboard />)

    expect(screen.getByTestId('analytics-dashboard')).toBeInTheDocument()
    expect(screen.getByText('No sessions recorded yet')).toBeInTheDocument()
    // No KPI tiles or insight strip in the empty state.
    expect(screen.queryByTestId('insight-strip')).not.toBeInTheDocument()
    // And no controls with nothing to act on: the range chips changed
    // nothing and the delete link opened a question about an empty history.
    expect(screen.queryByRole('group', { name: 'Time range' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('reset-all-stats')).not.toBeInTheDocument()
  })

  it('makes the session table a tab stop only while it scrolls sideways', () => {
    useStatsStore.setState({ sessions: [makeSession()], lifetimeStats: { ...emptyLifetimeStats, totalSessions: 1 } })
    const { unmount } = render(<AnalyticsDashboard />)
    // jsdom has no layout: nothing overflows, so nothing is added to the tab order.
    expect(screen.getByTestId('scroll-fade')).not.toHaveAttribute('tabindex')
    unmount()

    const width = vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(900)
    const room = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300)
    try {
      render(<AnalyticsDashboard />)
      expect(screen.getByTestId('scroll-fade')).toHaveAttribute('tabindex', '0')
    } finally {
      width.mockRestore()
      room.mockRestore()
    }
  })

  it('writes the streak insight as a phrase, in every language', async () => {
    // "Du bist auf einer 6 — …": the sentence expects "6-Tage-Serie" and was
    // handed the bare number, in all seven languages.
    const DAY = 86_400_000
    const sessions = [0, 1, 2, 3].map(d => makeSession({ timestamp: new Date(Date.now() - d * DAY).toISOString() }))
    useStatsStore.setState({ sessions, lifetimeStats: { ...emptyLifetimeStats, totalSessions: 4 } })
    const expected: Record<Locale, string> = {
      en: 'on a 4-day streak',
      de: 'auf einer 4-Tage-Serie',
      es: 'una racha de 4 días',
      fr: 'une série de 4 jours',
      it: 'una serie di 4 giorni',
      pt: 'numa sequência de 4 dias',
      tr: '4 günlük seri üzerindesiniz',
    }
    try {
      for (const [lang, phrase] of Object.entries(expected) as [Locale, string][]) {
        await setLocale(lang)
        const { unmount } = render(<AnalyticsDashboard />)
        const strip = screen.getByTestId('insight-strip')
        expect(strip.textContent, lang).toContain(phrase)
        // The phrase is the part set in gold.
        expect(strip.querySelector('b')?.textContent, lang).toMatch(/4/)
        unmount()
      }
    } finally {
      await setLocale('en')
    }
  })

  it('counts the streak record in days, never in answers', () => {
    // The footnote printed lifetimeStats.bestStreak — the longest run of
    // correct answers in one session — under a streak in days.
    const DAY = 86_400_000
    const days = [0, 1, 10, 11, 12, 13, 14]
    const sessions = days.map(d => makeSession({ timestamp: new Date(Date.now() - d * DAY).toISOString(), bestStreak: 40 }))
    useStatsStore.setState({ sessions, lifetimeStats: { ...emptyLifetimeStats, totalSessions: 7, bestStreak: 40 } })
    render(<AnalyticsDashboard />)
    const tile = screen.getByTestId('kpi-streak')
    expect(within(tile).getByText('2')).toBeInTheDocument()
    expect(within(tile).getByTestId('kpi-pill')).toHaveTextContent('Best 5 days')
    expect(tile.textContent).not.toContain('40')
  })

  it('says there is no weak hand rather than listing well-played ones', () => {
    const sessions = [
      makeSession({
        mode: 'deviationFlashCards',
        details: {
          type: 'deviationFlashCards',
          deviationSet: 'i18',
          perDeviation: { '15 vs 10': { correct: 24, incorrect: 1 }, '11 vs A': { correct: 9, incorrect: 1 } },
        },
      }),
    ]
    useStatsStore.setState({ sessions, lifetimeStats: { ...emptyLifetimeStats, totalSessions: 1 } })
    render(<AnalyticsDashboard />)
    expect(screen.queryByTestId('weakest-hands')).not.toBeInTheDocument()
    expect(screen.queryByTestId('drill-weakest-hands')).not.toBeInTheDocument()
    expect(screen.getByTestId('weakest-none')).toHaveTextContent(/No weak hands/)
  })

  it('renders the KPI row and insight strip with data', () => {
    const sessions = [makeSession({ totalQuestions: 10, correctAnswers: 8 })]
    useStatsStore.setState({
      sessions,
      lifetimeStats: { ...emptyLifetimeStats, totalSessions: 1, totalQuestions: 10, totalCorrect: 8 },
    })
    render(<AnalyticsDashboard />)

    expect(screen.getByTestId('insight-strip')).toBeInTheDocument()
    // Accuracy KPI shows 80% (value + small unit rendered separately)
    expect(within(screen.getByTestId('kpi-accuracy')).getByText('80')).toBeInTheDocument()
    expect(within(screen.getByTestId('kpi-sessions')).getByText('1')).toBeInTheDocument()
  })

  it('renders the weakest-hands block from deviation data', () => {
    const sessions = [
      makeSession({
        mode: 'deviationFlashCards',
        details: {
          type: 'deviationFlashCards',
          deviationSet: 'i18',
          perDeviation: { '16 vs 10': { correct: 2, incorrect: 8 } },
        },
      }),
    ]
    useStatsStore.setState({ sessions, lifetimeStats: { ...emptyLifetimeStats, totalSessions: 1 } })
    render(<AnalyticsDashboard />)

    const weak = screen.getByTestId('weakest-hands')
    expect(within(weak).getByText('16 vs 10')).toBeInTheDocument()
    // 80% miss-rate shown
    expect(within(weak).getByText('80%')).toBeInTheDocument()
  })

  it('"Drill these hands" hands the ranked list to the flashcards, not just the mode', () => {
    const sessions = [
      makeSession({
        mode: 'deviationFlashCards',
        details: {
          type: 'deviationFlashCards',
          deviationSet: 'i18',
          perDeviation: {
            '16 vs 10': { correct: 2, incorrect: 8 },
            'Insurance': { correct: 5, incorrect: 5 },
            '12 vs 3': { correct: 9, incorrect: 1 },
          },
        },
      }),
    ]
    useStatsStore.setState({ sessions, lifetimeStats: { ...emptyLifetimeStats, totalSessions: 1 } })
    useAppStore.setState({ currentMode: 'analytics', flashFocus: null })
    render(<AnalyticsDashboard />)

    fireEvent.click(screen.getByTestId('drill-weakest-hands'))
    expect(useAppStore.getState().currentMode).toBe('deviationTraining')
    // Weakest first, and only the hands the list shows: "12 vs 3" is played
    // right nine times in ten and stays out of the drill.
    expect(useAppStore.getState().flashFocus).toEqual(['16 vs 10', 'Insurance'])
  })

  it('renders the real Casino Session edge block', () => {
    const sessions = [
      makeSession({
        mode: 'casinoSession',
        details: {
          type: 'casinoSession', handsPlayed: 40, netProfit: 250, overallScore: 82, grade: 'B',
          betAccuracy: 80, playAccuracy: 85, countAccuracy: 90, deviationAccuracy: 75,
          numBots: 2, hadBlackjack: true, longestWinStreak: 3, splitAces: false, maxSplitHands: 2,
        },
      }),
    ]
    useStatsStore.setState({ sessions, lifetimeStats: { ...emptyLifetimeStats, totalSessions: 1 } })
    render(<AnalyticsDashboard />)

    expect(screen.getByTestId('edge-chart')).toBeInTheDocument()
    expect(screen.getByText('+$250')).toBeInTheDocument()
    // One session is "1 session": the line had no singular.
    expect(screen.getByText(/^1 session · 40 hands$/)).toBeInTheDocument()
  })

  it('switches range when a chip is clicked', () => {
    useStatsStore.setState({ sessions: [makeSession()], lifetimeStats: { ...emptyLifetimeStats, totalSessions: 1 } })
    render(<AnalyticsDashboard />)

    const chip7d = screen.getByRole('button', { name: '7d' })
    fireEvent.click(chip7d)
    expect(chip7d).toHaveAttribute('aria-pressed', 'true')
  })

  it('resets data only after confirmation, in the app’s own dialog, and says it is done', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm')
    const resetSpy = vi.fn().mockResolvedValue(undefined)
    useStatsStore.setState({ sessions: [makeSession()], lifetimeStats: withData, resetAllStats: resetSpy })
    render(<AnalyticsDashboard />)

    fireEvent.click(screen.getByTestId('reset-all-stats'))
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(resetSpy).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('delete-history-confirm'))
    expect(resetSpy).toHaveBeenCalled()
    const done = await screen.findByTestId('reset-done')
    expect(done).toHaveAttribute('role', 'status')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    confirmSpy.mockRestore()
  })

  it('tells the user when the deletion fails', async () => {
    // It was fire-and-forget: a failed clear left the old data on screen with
    // nothing said, after the user had already confirmed a destructive action.
    const resetSpy = vi.fn().mockRejectedValue(new Error('offline'))
    useStatsStore.setState({ sessions: [makeSession()], lifetimeStats: withData, resetAllStats: resetSpy })
    render(<AnalyticsDashboard />)

    fireEvent.click(screen.getByTestId('reset-all-stats'))
    fireEvent.click(screen.getByTestId('delete-history-confirm'))

    // Not `toHaveTextContent('offline')`: the thrown text is for the console.
    // After confirming a destructive action, what the reader needs is whether
    // anything was deleted — the message says nothing was.
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 })
    expect(alert.textContent).not.toContain('offline')
    expect(alert.textContent).toContain('Nothing was changed')
    expect(screen.queryByTestId('reset-done')).not.toBeInTheDocument()
  })

  it('promises only what it actually deletes', () => {
    // The old wording said "reset all training data". It cleared the session
    // history and nothing else — level, XP, achievements and challenge progress
    // all survived, so anyone asking for a clean slate was told they had one.
    useStatsStore.setState({ sessions: [makeSession()], lifetimeStats: withData, resetAllStats: vi.fn() })
    render(<AnalyticsDashboard />)

    fireEvent.click(screen.getByTestId('reset-all-stats'))

    const asked = screen.getByRole('alertdialog').textContent ?? ''
    expect(asked).toMatch(/level|XP|achievements/i)
    expect(asked).not.toMatch(/all training data/i)
  })

  it('does not reset when confirmation is cancelled', async () => {
    const resetSpy = vi.fn().mockResolvedValue(undefined)
    useStatsStore.setState({ sessions: [makeSession()], lifetimeStats: withData, resetAllStats: resetSpy })
    render(<AnalyticsDashboard />)

    fireEvent.click(screen.getByTestId('reset-all-stats'))
    fireEvent.click(screen.getByTestId('delete-history-keep'))
    expect(resetSpy).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })
})

describe('AnalyticsDashboard — the training plan strip', () => {
  const withData = (sessions: TrainingSessionResult[]) =>
    useStatsStore.setState({
      sessions,
      lifetimeStats: { ...emptyLifetimeStats, totalSessions: sessions.length, totalQuestions: 10, totalCorrect: 8 },
      isLoading: false,
      loadStats: noopLoadStats,
    })

  beforeEach(() => {
    localStorage.clear()
  })

  it('says nothing about a plan the learner has not been placed on', () => {
    // An empty progress bar would imply a plan exists.
    withData([makeSession()])
    render(<AnalyticsDashboard />)
    expect(screen.queryByTestId('analytics-plan-strip')).toBeNull()
  })

  it('names the stage the learner is on', () => {
    localStorage.setItem('bjt_placement', 'hi-lo')
    withData([makeSession()])
    render(<AnalyticsDashboard />)

    const strip = screen.getByTestId('analytics-plan-strip')
    expect(within(strip).getByText('The Hi-Lo count')).toBeInTheDocument()
    // Placed at index 2 of 7: the two stages behind the starting point are
    // behind, and with no goal chosen the road runs to the last of the seven.
    expect(within(strip).getByText(/2 of 7 stages/)).toBeInTheDocument()
  })

  /**
   * Good Speed Drills, `count` of them over `days` different calendar days
   * ending today. Whole days apart, so each is its own local day.
   */
  const speedDrills = (count: number, days: number) =>
    Array.from({ length: count }, (_, i) => makeSession({
      accuracy: 0.95,
      timestamp: new Date(Date.now() - (i % days) * 86_400_000).toISOString(),
    }))
  const hiLo = CURRICULUM.find(s => s.id === 'hi-lo')!.drill!

  it('counts cleared stages the same way the plan does', () => {
    localStorage.setItem('bjt_placement', 'hi-lo')
    // The stage's own bar, read from the curriculum: its sessions, on its days.
    withData(speedDrills(hiLo.minSessions, hiLo.minDays))
    render(<AnalyticsDashboard />)

    // The plan's rule (`TrainingPlan`, `doneCount` / `totalCount`): done is
    // every stage behind the starting point plus the ones cleared since, and
    // the total is the road up to and including the goal's last stage.
    const from = CURRICULUM.findIndex(s => s.id === 'hi-lo')
    const goalIndex = CURRICULUM.findIndex(s => s.id === goalStage('serious'))
    const clearedSincePlacement = 1 // hi-lo itself
    const strip = screen.getByTestId('analytics-plan-strip')
    expect(within(strip).getByText(new RegExp(`${from + clearedSincePlacement} of ${goalIndex + 1} stages`))).toBeInTheDocument()
    expect(within(strip).getByText(/3 of 7 stages/)).toBeInTheDocument()
    expect(within(strip).getByText('True count')).toBeInTheDocument()
  })

  it('ends the road where the chosen goal ends, as the plan does', () => {
    // "Curious" stops at the true count, the fourth stage of seven. Counted
    // to the end of the curriculum, this strip would say "3 of 7" above a
    // plan that says "3 of 4".
    localStorage.setItem('bjt_placement', 'hi-lo')
    localStorage.setItem('bjt_learner_profile', JSON.stringify({ goal: 'curious', commitment: 'regular' }))
    withData(speedDrills(hiLo.minSessions, hiLo.minDays))
    render(<AnalyticsDashboard />)

    expect(goalStage('curious')).toBe('true-count')
    const strip = screen.getByTestId('analytics-plan-strip')
    expect(within(strip).getByText(/3 of 4 stages/)).toBeInTheDocument()
  })

  it('does not count a stage cleared beyond the goal', () => {
    // Placed past where the goal ends: nothing after the goal may be added
    // to a road that stops before it.
    localStorage.setItem('bjt_placement', 'hi-lo')
    localStorage.setItem('bjt_learner_profile', JSON.stringify({ goal: 'curious', commitment: 'regular' }))
    localStorage.setItem('bjt_claimed_stages', JSON.stringify(['deviations', 'bet-spread']))
    withData([makeSession()])
    render(<AnalyticsDashboard />)

    const strip = screen.getByTestId('analytics-plan-strip')
    expect(within(strip).getByText(/2 of 4 stages/)).toBeInTheDocument()
  })

  it('does not call a stage cleared that was drilled in one sitting', () => {
    // The plan says "come back on other days"; this page must not say "done".
    localStorage.setItem('bjt_placement', 'hi-lo')
    withData(speedDrills(hiLo.minSessions * 2, 1))
    render(<AnalyticsDashboard />)

    const strip = screen.getByTestId('analytics-plan-strip')
    expect(within(strip).getByText(/2 of 7 stages/)).toBeInTheDocument()
    expect(within(strip).getByText('The Hi-Lo count')).toBeInTheDocument()
  })

  it('keeps a stage that was already paid for cleared', () => {
    // Finished under the old, shorter bar: the plan keeps it, so this does too.
    localStorage.setItem('bjt_placement', 'hi-lo')
    localStorage.setItem('bjt_claimed_stages', JSON.stringify(['hi-lo']))
    withData(speedDrills(3, 1))
    render(<AnalyticsDashboard />)

    const strip = screen.getByTestId('analytics-plan-strip')
    expect(within(strip).getByText(/3 of 7 stages/)).toBeInTheDocument()
    expect(within(strip).getByText('True count')).toBeInTheDocument()
  })

  it('opens the plan', () => {
    localStorage.setItem('bjt_placement', 'hi-lo')
    withData([makeSession()])
    render(<AnalyticsDashboard />)

    fireEvent.click(screen.getByTestId('analytics-plan-strip'))
    expect(useAppStore.getState().currentMode).toBe('plan')
  })

  it('stays hidden in the empty state, where there are no numbers to place', () => {
    localStorage.setItem('bjt_placement', 'hi-lo')
    useStatsStore.setState({ sessions: [], lifetimeStats: emptyLifetimeStats, isLoading: false, loadStats: noopLoadStats })
    render(<AnalyticsDashboard />)
    expect(screen.queryByTestId('analytics-plan-strip')).toBeNull()
  })
})
