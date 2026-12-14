import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const stopReminder = vi.fn<(t: string) => Promise<void>>()
vi.mock('../services/supabase/practice-reminder', async importOriginal => ({
  ...(await importOriginal<typeof import('../services/supabase/practice-reminder')>()),
  stopReminder: (t: string) => stopReminder(t),
}))
vi.mock('../services/failure-log', () => ({ logFailure: vi.fn() }))

import { ReminderOffPage } from './ReminderOffPage'

const token = '3f2b8c1e-0000-4000-8000-1234567890ab'
const show = () => render(<MemoryRouter><ReminderOffPage /></MemoryRouter>)

beforeEach(() => { stopReminder.mockReset().mockResolvedValue(undefined) })
afterEach(() => { cleanup(); window.location.hash = '' })

describe('ReminderOffPage', () => {
  it('switches off on the button, not on opening the link', async () => {
    window.location.hash = token
    show()
    expect(stopReminder).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('reminder-off-button'))
    expect(await screen.findByText('Reminders are off')).toBeInTheDocument()
    expect(stopReminder).toHaveBeenCalledWith(token)
  })

  it('keeps the button and says so when it did not work', async () => {
    stopReminder.mockRejectedValue(new Error('down'))
    window.location.hash = token
    show()
    fireEvent.click(screen.getByTestId('reminder-off-button'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByTestId('reminder-off-button')).toBeEnabled()
  })

  it('points to the account when the link is incomplete', () => {
    show()
    expect(screen.queryByTestId('reminder-off-button')).toBeNull()
    expect(screen.getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/account')
  })
})
