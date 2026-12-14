import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const fetchReminderOn = vi.fn<() => Promise<boolean | null>>()
const setReminderOn = vi.fn<(on: boolean) => Promise<void>>()
vi.mock('../../services/supabase/practice-reminder', () => ({
  fetchReminderOn: () => fetchReminderOn(),
  setReminderOn: (on: boolean) => setReminderOn(on),
}))
vi.mock('../../services/failure-log', () => ({ logFailure: vi.fn() }))

import { ReminderToggle } from './ReminderToggle'
import { ReminderOffer, REMINDER_OFFER_KEY } from './ReminderOffer'
import { useStatsStore } from '../../store/stats-store'

beforeEach(() => {
  localStorage.clear()
  fetchReminderOn.mockReset().mockResolvedValue(false)
  setReminderOn.mockReset().mockResolvedValue(undefined)
  useStatsStore.setState({ sessions: [{}, {}, {}] as never })
})
afterEach(cleanup)

/** Let the state query answer. */
const settle = () => new Promise(r => setTimeout(r, 0))

describe('ReminderToggle', () => {
  it('is off until somebody moves it, and then saves', async () => {
    render(<ReminderToggle />)
    const toggle = await screen.findByTestId('account-reminder-toggle')
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(setReminderOn).not.toHaveBeenCalled()
    fireEvent.click(toggle)
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'))
    expect(setReminderOn).toHaveBeenCalledWith(true)
  })

  it('goes back and says so when it was not saved', async () => {
    setReminderOn.mockRejectedValue(new Error('down'))
    render(<ReminderToggle />)
    const toggle = await screen.findByTestId('account-reminder-toggle')
    fireEvent.click(toggle)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-checked', 'false')
  })

  it('shows no switch while the state is unknown', async () => {
    fetchReminderOn.mockResolvedValue(null)
    const { container } = render(<ReminderToggle />)
    await settle()
    expect(container).toBeEmptyDOMElement()
  })
})

describe('ReminderOffer', () => {
  it('switches on only on yes, and does not ask again', async () => {
    render(<ReminderOffer />)
    fireEvent.click(await screen.findByTestId('reminder-offer-yes'))
    expect(await screen.findByRole('status')).toBeInTheDocument()
    expect(setReminderOn).toHaveBeenCalledWith(true)
    expect(localStorage.getItem(REMINDER_OFFER_KEY)).not.toBeNull()
  })

  it('goes away for good on the cross, without switching anything on', async () => {
    const { container, unmount } = render(<ReminderOffer />)
    fireEvent.click(await screen.findByTestId('reminder-offer-no'))
    expect(container).toBeEmptyDOMElement()
    expect(setReminderOn).not.toHaveBeenCalled()
    unmount()
    const again = render(<ReminderOffer />)
    await settle()
    expect(again.container).toBeEmptyDOMElement()
  })

  it.each([
    ['a newcomer', () => useStatsStore.setState({ sessions: [{}] as never })],
    ['somebody who has it on', () => fetchReminderOn.mockResolvedValue(true)],
    ['an unknown state', () => fetchReminderOn.mockResolvedValue(null)],
  ])('is not shown to %s', async (_who, arrange) => {
    arrange()
    const { container } = render(<ReminderOffer />)
    await settle()
    expect(container).toBeEmptyDOMElement()
  })
})
