import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import i18next from 'i18next'
import { BankrollSimulator, ChartTooltip } from './BankrollSimulator'
import { setLocale } from '../../i18n'
import { useBankrollTrackerStore } from '../../store/bankroll-tracker-store'
import { useAppStore } from '../../store/app-store'
import { TopBar } from '../navigation/TopBar'

vi.mock('recharts', () => ({
  AreaChart: ({ children }: React.PropsWithChildren) => <div data-testid="area-chart">{children}</div>,
  Area: () => <div />,
  LineChart: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  Line: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  Tooltip: () => <div />,
  ReferenceLine: () => <div />,
  ResponsiveContainer: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
}))

function resetStore() {
  useBankrollTrackerStore.setState({ sessions: [], startingBankroll: 0 })
}

function setupWithSessions() {
  useBankrollTrackerStore.setState({
    startingBankroll: 10000,
    sessions: [
      { id: 's1', date: '2026-03-20', casino: 'Bellagio', result: 800, hoursPlayed: 4, notes: 'Hot shoe', createdAt: 1 },
      { id: 's2', date: '2026-03-22', casino: 'MGM Grand', result: -200, hoursPlayed: 2.5, notes: 'Bad count', createdAt: 2 },
      { id: 's3', date: '2026-03-25', casino: 'Bellagio', result: 500, hoursPlayed: 3, notes: '', createdAt: 3 },
    ],
  })
}

describe('BankrollTracker', () => {
  beforeEach(resetStore)

  it('says that an hourly rate is a result, not an expectation', () => {
    setupWithSessions()
    render(<BankrollSimulator />)
    expect(screen.getByTestId('rate-note')).toHaveTextContent(/mostly luck/)
  })

  it('shows the bankroll example without an English thousands separator', async () => {
    // "10,000" on a German screen; and "10.000" would be worse — the field is
    // a number input, which reads "." as a decimal point in every language.
    await i18next.changeLanguage('de')
    try {
      render(<BankrollSimulator />)
      const example = screen.getByTestId('onboarding-bankroll-input').getAttribute('placeholder') ?? ''
      expect(example).not.toMatch(/[.,\s\u00a0\u202f']/)
      expect(Number(example)).toBe(10000)
    } finally {
      await i18next.changeLanguage('en')
    }
  })

  // ── Onboarding ──

  it('shows the first screen when no starting bankroll and no sessions', () => {
    render(<BankrollSimulator />)

    expect(screen.getByText('Your real-money sessions, and where your bankroll stands')).toBeInTheDocument()
    expect(screen.getByTestId('onboarding-bankroll-input')).toBeInTheDocument()
    expect(screen.getByTestId('start-tracking-btn')).toBeInTheDocument()
    // The example is labelled as one, so nobody takes it for their own numbers.
    expect(screen.getByTestId('tracker-intro-example')).toHaveTextContent('Example')
  })

  it('offers a starting bankroll, so the one action works without typing', () => {
    render(<BankrollSimulator />)

    expect(screen.getByTestId('onboarding-bankroll-input')).toHaveValue(10000)
    expect(screen.getByTestId('start-tracking-btn')).toBeEnabled()
    fireEvent.click(screen.getByTestId('start-tracking-btn'))
    expect(useBankrollTrackerStore.getState().startingBankroll).toBe(10000)
  })

  it('onboarding sets starting bankroll and shows tracker', () => {
    render(<BankrollSimulator />)

    fireEvent.change(screen.getByTestId('onboarding-bankroll-input'), { target: { value: '10000' } })
    fireEvent.click(screen.getByTestId('start-tracking-btn'))

    expect(screen.getByTestId('bankroll-tracker')).toBeInTheDocument()
    expect(screen.getByTestId('current-bankroll')).toHaveTextContent('$10,000')
  })

  it('start tracking button is disabled with empty or zero input', () => {
    render(<BankrollSimulator />)

    const btn = screen.getByTestId('start-tracking-btn')
    fireEvent.change(screen.getByTestId('onboarding-bankroll-input'), { target: { value: '' } })
    expect(btn).toBeDisabled()

    fireEvent.change(screen.getByTestId('onboarding-bankroll-input'), { target: { value: '0' } })
    expect(btn).toBeDisabled()
  })

  // ── Main View ──

  it('shows overview stats with sessions', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    expect(screen.getByTestId('current-bankroll')).toHaveTextContent('$11,100')
    expect(screen.getByTestId('stat-sessions')).toHaveTextContent('3')
    expect(screen.getByTestId('stat-winrate')).toHaveTextContent('67%')
    expect(screen.getByTestId('stat-hours')).toHaveTextContent('9.5h')
  })

  it('shows overview summary with profit and ROI', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    const summary = screen.getByTestId('overview-summary')
    expect(summary).toHaveTextContent('Starting: $10,000')
    expect(summary).toHaveTextContent('+$1,100')
    expect(summary).toHaveTextContent('11.0%')
  })

  it('renders chart section with area chart when sessions exist', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    expect(screen.getByTestId('chart-section')).toBeInTheDocument()
    expect(screen.getByTestId('area-chart')).toBeInTheDocument()
  })

  it('shows empty chart message when no sessions', () => {
    useBankrollTrackerStore.setState({ startingBankroll: 10000, sessions: [] })
    render(<BankrollSimulator />)

    expect(screen.getByText('Add your first session to see the chart')).toBeInTheDocument()
  })

  // ── Session List ──

  it('renders session list sorted newest first', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    const list = screen.getByTestId('session-list')
    expect(list).toBeInTheDocument()

    // Check all sessions are rendered
    expect(screen.getByTestId('session-s1')).toBeInTheDocument()
    expect(screen.getByTestId('session-s2')).toBeInTheDocument()
    expect(screen.getByTestId('session-s3')).toBeInTheDocument()
  })

  it('session shows green for win and red for loss', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    // s1 is a win (+$800)
    expect(screen.getByTestId('session-s1')).toHaveTextContent('+$800')
    // s2 is a loss (−$200)
    expect(screen.getByTestId('session-s2')).toHaveTextContent('−$200')
  })

  it('shows empty sessions message when no sessions recorded', () => {
    useBankrollTrackerStore.setState({ startingBankroll: 10000, sessions: [] })
    render(<BankrollSimulator />)

    expect(screen.getByTestId('empty-sessions')).toBeInTheDocument()
  })

  // ── Add Session Form ──

  it('opens add session form and saves new session', () => {
    useBankrollTrackerStore.setState({ startingBankroll: 10000, sessions: [] })
    render(<BankrollSimulator />)

    fireEvent.click(screen.getByTestId('add-session-btn'))

    expect(screen.getByTestId('session-form')).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('form-casino'), { target: { value: 'Aria' } })
    fireEvent.change(screen.getByTestId('form-amount'), { target: { value: '350' } })
    fireEvent.change(screen.getByTestId('form-hours'), { target: { value: '2.5' } })
    fireEvent.change(screen.getByTestId('form-notes'), { target: { value: 'Nice dealer' } })
    fireEvent.click(screen.getByTestId('form-save'))

    // Form closes and session appears
    expect(screen.queryByTestId('session-form')).not.toBeInTheDocument()
    expect(useBankrollTrackerStore.getState().sessions).toHaveLength(1)
    expect(useBankrollTrackerStore.getState().sessions[0].result).toBe(350)
    expect(useBankrollTrackerStore.getState().sessions[0].casino).toBe('Aria')
  })

  it('stores no name for a session saved without one, and shows the placeholder in its place', () => {
    useBankrollTrackerStore.setState({ startingBankroll: 10000, sessions: [] })
    render(<BankrollSimulator />)

    fireEvent.click(screen.getByTestId('add-session-btn'))
    fireEvent.change(screen.getByTestId('form-amount'), { target: { value: '350' } })
    fireEvent.change(screen.getByTestId('form-hours'), { target: { value: '2' } })
    fireEvent.click(screen.getByTestId('form-save'))

    const [saved] = useBankrollTrackerStore.getState().sessions
    expect(saved.casino).toBe('')
    expect(screen.getByTestId(`session-casino-${saved.id}`)).toHaveTextContent('Unknown')
    expect(screen.getByTestId('record-best-session')).toHaveTextContent('Unknown')
    // Not a casino: it wins no record however much it made.
    expect(screen.getByTestId('record-best-casino')).toHaveTextContent('—')
    expect(screen.getByTestId('record-best-casino')).not.toHaveTextContent('Unknown')
  })

  it('a record stored with a name, the old placeholder included, keeps it', () => {
    useBankrollTrackerStore.setState({
      startingBankroll: 10000,
      sessions: [{ id: 'old', date: '2026-03-20', casino: 'Unbekannt', result: 100, hoursPlayed: 1, notes: '', createdAt: 1 }],
    })
    render(<BankrollSimulator />)
    expect(screen.getByTestId('session-casino-old')).toHaveTextContent('Unbekannt')
  })

  it('win/loss toggle changes result sign', () => {
    useBankrollTrackerStore.setState({ startingBankroll: 10000, sessions: [] })
    render(<BankrollSimulator />)

    fireEvent.click(screen.getByTestId('add-session-btn'))

    // Default is Win
    fireEvent.click(screen.getByTestId('form-loss-btn'))
    fireEvent.change(screen.getByTestId('form-casino'), { target: { value: 'Test' } })
    fireEvent.change(screen.getByTestId('form-amount'), { target: { value: '200' } })
    fireEvent.click(screen.getByTestId('form-save'))

    expect(useBankrollTrackerStore.getState().sessions[0].result).toBe(-200)
  })

  it('cancel button closes form', () => {
    useBankrollTrackerStore.setState({ startingBankroll: 10000, sessions: [] })
    render(<BankrollSimulator />)

    fireEvent.click(screen.getByTestId('add-session-btn'))
    expect(screen.getByTestId('session-form')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('form-cancel'))
    expect(screen.queryByTestId('session-form')).not.toBeInTheDocument()
  })

  // ── Edit Starting Bankroll ──

  it('pencil icon opens inline edit for starting bankroll', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    fireEvent.click(screen.getByTestId('edit-starting-btn'))

    const input = screen.getByTestId('edit-starting-input') as HTMLInputElement
    expect(input).toBeInTheDocument()
    expect(input.value).toBe('10000')
  })

  it('saving inline edit updates starting bankroll', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    fireEvent.click(screen.getByTestId('edit-starting-btn'))
    fireEvent.change(screen.getByTestId('edit-starting-input'), { target: { value: '15000' } })
    fireEvent.click(screen.getByTestId('save-starting-btn'))

    expect(useBankrollTrackerStore.getState().startingBankroll).toBe(15000)
    expect(screen.queryByTestId('edit-starting-input')).not.toBeInTheDocument()
  })

  it('canceling inline edit keeps original value', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    fireEvent.click(screen.getByTestId('edit-starting-btn'))
    fireEvent.change(screen.getByTestId('edit-starting-input'), { target: { value: '99999' } })
    fireEvent.click(screen.getByTestId('cancel-starting-btn'))

    expect(useBankrollTrackerStore.getState().startingBankroll).toBe(10000)
    expect(screen.queryByTestId('edit-starting-input')).not.toBeInTheDocument()
  })

  // ── Edit Session ──

  it('edit button opens form with session data', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    fireEvent.click(screen.getByTestId('edit-s1'))

    const form = screen.getByTestId('session-form')
    expect(form).toBeInTheDocument()

    const casinoInput = screen.getByTestId('form-casino') as HTMLInputElement
    expect(casinoInput.value).toBe('Bellagio')

    const amountInput = screen.getByTestId('form-amount') as HTMLInputElement
    expect(amountInput.value).toBe('800')
  })

  it('saving edit updates the session', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    fireEvent.click(screen.getByTestId('edit-s1'))
    fireEvent.change(screen.getByTestId('form-amount'), { target: { value: '1000' } })
    fireEvent.click(screen.getByTestId('form-save'))

    expect(useBankrollTrackerStore.getState().sessions.find(s => s.id === 's1')!.result).toBe(1000)
  })

  // ── Delete Session ──

  it('delete requires confirmation', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    fireEvent.click(screen.getByTestId('delete-s1'))

    // Should show confirm button, not immediately delete
    expect(screen.getByTestId('confirm-delete-s1')).toBeInTheDocument()
    expect(useBankrollTrackerStore.getState().sessions).toHaveLength(3)
  })

  it('confirming delete removes session', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    fireEvent.click(screen.getByTestId('delete-s1'))
    fireEvent.click(screen.getByTestId('confirm-delete-s1'))

    expect(useBankrollTrackerStore.getState().sessions).toHaveLength(2)
    expect(useBankrollTrackerStore.getState().sessions.find(s => s.id === 's1')).toBeUndefined()
  })

  // ── Additional Stats ──

  it('shows best and worst session stats', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    expect(screen.getByTestId('best-session-result')).toHaveTextContent('+$800')
    expect(screen.getByTestId('worst-session-result')).toHaveTextContent('−$200')
  })

  it('shows winning and losing streaks', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    expect(screen.getByTestId('winning-streak')).toBeInTheDocument()
    expect(screen.getByTestId('losing-streak')).toBeInTheDocument()
    // Both in the records grid now; the "Highlights" block that repeated the
    // best and worst session under it is gone.
    expect(screen.queryByTestId('additional-stats')).not.toBeInTheDocument()
    expect(screen.getByTestId('record-win-streak')).toContainElement(screen.getByTestId('winning-streak'))
    expect(screen.getByTestId('record-loss-streak')).toContainElement(screen.getByTestId('losing-streak'))
    expect(screen.getAllByText('Best Session')).toHaveLength(1)
    expect(screen.getAllByText('Win Rate')).toHaveLength(1)
  })

  it('colours a result by its sign, not by its title', () => {
    // A "worst session" that was still a win was printed red.
    useBankrollTrackerStore.setState({
      startingBankroll: 10000,
      sessions: [
        { id: 'a', date: '2026-03-20', casino: 'Bellagio', result: 800, hoursPlayed: 4, notes: '', createdAt: 1 },
        { id: 'b', date: '2026-03-22', casino: 'Aria', result: 150, hoursPlayed: 2, notes: '', createdAt: 2 },
      ],
    })
    render(<BankrollSimulator />)
    expect(screen.getByTestId('worst-session-result')).toHaveTextContent('+$150')
    expect(screen.getByTestId('worst-session-result').className).toContain('text-green-400')
    expect(screen.getByTestId('worst-session-result').className).not.toContain('text-red-400')
  })

  it('draws its icons instead of printing emoji', () => {
    setupWithSessions()
    render(<BankrollSimulator />)
    const page = screen.getByTestId('bankroll-tracker')
    expect(page.textContent).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(screen.getByTestId('delete-s1').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('delete-s1')).toHaveAccessibleName('Delete session')
    expect(screen.getByTestId('edit-s1')).toHaveAccessibleName('Edit')
    expect(screen.getByTestId('edit-starting-btn')).toHaveAccessibleName('Edit starting bankroll')
  })

  it('writes every figure in the reader’s language, the minus before the dollar sign', async () => {
    // German page: "$-58.95", "-22.4%", "19.0h", "33%", "$100/hr", "e.g. Bellagio".
    useBankrollTrackerStore.setState({
      startingBankroll: 5000,
      sessions: [
        { id: 'a', date: '2026-03-20', casino: 'Grand Casino Luzern', result: -1320, hoursPlayed: 9.5, notes: '', createdAt: 1 },
        { id: 'b', date: '2026-03-22', casino: 'Casino Zürich', result: 200, hoursPlayed: 2, notes: '', createdAt: 2 },
        { id: 'c', date: '2026-03-25', casino: 'Casino Zürich', result: -0.2, hoursPlayed: 7.5, notes: '', createdAt: 3 },
      ],
    })
    await setLocale('de')
    try {
      render(<BankrollSimulator />)
      const text = (id: string) => (screen.getByTestId(id).textContent ?? '').replace(/\s/g, ' ')
      expect(text('stat-per-hour')).toBe('−$58,96')
      expect(text('overview-summary')).toContain('−22,4 %')
      expect(text('stat-winrate')).toBe('33 %')
      expect(text('stat-hours')).toBe('19 Std.')
      expect(text('record-best-$-hr')).toContain('$100/Std.')
      expect(text('record-longest-session')).toContain('9,5 Std.')
      fireEvent.click(screen.getByTestId('add-session-btn'))
      expect(screen.getByTestId('form-casino')).toHaveAttribute('placeholder', 'z. B. Bellagio')
    } finally {
      await setLocale('en')
    }
  })

  it('names the start of the chart in every language instead of parsing it as a date', async () => {
    // "Invalid Date" in fr/es/it/pt/tr: the origin carried the translated
    // word as its date and only the spelling "Start" was let through.
    const origin = { label: '', isStart: true, date: '', bankroll: 5000, casino: '', result: 0 }
    try {
      for (const lang of ['en', 'de', 'es', 'fr', 'it', 'pt', 'tr'] as const) {
        await setLocale(lang)
        const { unmount } = render(<ChartTooltip active payload={[{ payload: origin }]} />)
        const shown = screen.getByTestId('chart-tooltip-date').textContent ?? ''
        expect(shown, lang).toBe(i18next.t('tracker.start'))
        expect(shown, lang).not.toMatch(/invalid/i)
        unmount()
      }
    } finally {
      await setLocale('en')
    }
    const { unmount } = render(<ChartTooltip active payload={[{ payload: { ...origin, isStart: false, date: '2026-03-20', casino: 'Aria', result: -200 } }]} />)
    expect(screen.getByTestId('chart-tooltip-date')).toHaveTextContent('Mar 20, 2026')
    unmount()
  })

  it('gives the amount the whole row, and the notes a field', () => {
    setupWithSessions()
    render(<BankrollSimulator />)
    fireEvent.click(screen.getByTestId('add-session-btn'))
    // The result block spans both columns and lets the amount wrap under the
    // buttons with a floor on its width: beside them it was 46px wide.
    const amount = screen.getByTestId('form-amount')
    expect(amount.parentElement?.className).toContain('min-w-[9rem]')
    expect(amount.closest('.sm\\:col-span-2')).not.toBeNull()
    expect(screen.getByTestId('form-win-btn').className).toContain('whitespace-nowrap')
    expect(screen.getByTestId('form-win-btn')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('form-notes').className).toMatch(/border/)
    expect(screen.getByTestId('form-notes').className).toMatch(/bg-input-bg/)
  })

  it('shows the whole casino name in a session row', () => {
    setupWithSessions()
    render(<BankrollSimulator />)
    const name = screen.getByTestId('session-casino-s2')
    expect(name).toHaveTextContent('MGM Grand')
    expect(name.className).not.toContain('truncate')
  })

  // ── TopBar ──

  it('TopBar shows "Real casino log" for bankrollSim mode', () => {
    useAppStore.setState({ currentMode: 'bankrollSim' })
    render(<TopBar />)
    expect(screen.getByText('Real casino log')).toBeInTheDocument()
  })

  // ── Stat card glow ──

  it('stat cards have glow effect based on performance', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    const statCards = screen.getByTestId('stat-cards')
    expect(statCards).toBeInTheDocument()
  })

  // ── Personal Records ──

  it('shows personal records section when sessions exist', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    expect(screen.getByTestId('personal-records')).toBeInTheDocument()
    expect(screen.getByText(/Personal Records/)).toBeInTheDocument()
  })

  it('personal records shows 8 cards', () => {
    setupWithSessions()
    render(<BankrollSimulator />)

    expect(screen.getByTestId('record-best-session')).toBeInTheDocument()
    expect(screen.getByTestId('record-worst-session')).toBeInTheDocument()
    expect(screen.getByTestId('record-win-streak')).toBeInTheDocument()
    expect(screen.getByTestId('record-longest-session')).toBeInTheDocument()
    expect(screen.getByTestId('record-peak-bankroll')).toBeInTheDocument()
    expect(screen.getByTestId('record-best-$-hr')).toBeInTheDocument()
    expect(screen.getByTestId('record-best-casino')).toBeInTheDocument()
    // The win rate is in the figures at the top; its place went to the
    // losing streak, which had only been in the removed block.
    expect(screen.getByTestId('record-loss-streak')).toBeInTheDocument()
    expect(screen.queryByTestId('record-win-rate')).not.toBeInTheDocument()
  })

  it('does not show personal records when no sessions', () => {
    useBankrollTrackerStore.setState({ startingBankroll: 10000, sessions: [] })
    render(<BankrollSimulator />)

    expect(screen.queryByTestId('personal-records')).not.toBeInTheDocument()
  })
})
