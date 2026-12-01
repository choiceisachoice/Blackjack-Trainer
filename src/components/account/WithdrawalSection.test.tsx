import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { WithdrawalOutcome, WithdrawalReceipt } from '../../services/supabase/withdrawal'

const submitWithdrawal = vi.fn<(input: { name: string; email: string }) => Promise<WithdrawalOutcome>>()
const loadMyWithdrawals = vi.fn<() => Promise<WithdrawalReceipt[]>>()

vi.mock('../../services/supabase/withdrawal', () => ({
  submitWithdrawal: (input: { name: string; email: string }) => submitWithdrawal(input),
  loadMyWithdrawals: () => loadMyWithdrawals(),
  devWithdrawalPreview: () => null,
}))

import { WithdrawalSection } from './WithdrawalSection'
import { useEntitlementStore } from '../../store/entitlement-store'
import { useAuthStore } from '../../store/auth-store'

const DAY = 86_400_000

const RECEIPT: WithdrawalReceipt = {
  id: 'w-1', name: 'Anna Muster', email: 'anna@example.ch', contractRef: 'sub_1', plan: 'yearly',
  subscriptionStartedAt: '2026-11-28T09:00:00Z', receivedAt: '2026-12-01T14:03:22Z', emailSent: true,
}

function renderAt(path = '/account') {
  return render(<MemoryRouter initialEntries={[path]}><WithdrawalSection /></MemoryRouter>)
}

/** A yearly subscription that began `daysAgo` days ago. */
function subscribed(daysAgo: number) {
  useEntitlementStore.setState({
    status: 'active',
    currentPeriodEnd: Date.now() + (365 - daysAgo) * DAY,
    cancelAtPeriodEnd: false,
    loaded: true,
  })
}

beforeEach(() => {
  cleanup()
  submitWithdrawal.mockReset()
  loadMyWithdrawals.mockReset()
  loadMyWithdrawals.mockResolvedValue([])
  useAuthStore.setState({
    user: { id: 'u-1', email: 'anna@example.ch', user_metadata: { username: 'Anna Muster' } } as never,
  })
  useEntitlementStore.setState({ status: 'free', currentPeriodEnd: null, cancelAtPeriodEnd: false, loaded: true })
})

describe('WithdrawalSection', () => {
  it('shows the labelled button with the EU/EEA line during the first 14 days', () => {
    subscribed(3)
    renderAt()
    expect(screen.getByRole('button', { name: /Withdraw from contract/ })).toBeInTheDocument()
    expect(screen.getByText(/EU\/EEA, 14 days from conclusion/)).toBeInTheDocument()
  })

  it('is not shown without a subscription or after the period', () => {
    renderAt()
    expect(screen.queryByTestId('account-withdrawal')).toBeNull()
    cleanup()
    subscribed(40)
    renderAt()
    expect(screen.queryByTestId('account-withdrawal')).toBeNull()
  })

  it('always opens at #withdraw — the footer link and the Terms page lead there', () => {
    renderAt('/account#withdraw')
    expect(screen.getByTestId('withdrawal-form')).toBeInTheDocument()
  })

  it('asks for name, shows the contract, asks for the e-mail, then confirms — and shows the receipt', async () => {
    subscribed(3)
    submitWithdrawal.mockResolvedValue({ status: 'recorded', receipt: RECEIPT })
    renderAt()
    fireEvent.click(screen.getByRole('button', { name: /Withdraw from contract/ }))

    expect(screen.getByTestId('withdrawal-name')).toHaveValue('Anna Muster')
    expect(screen.getByTestId('withdrawal-email')).toHaveValue('anna@example.ch')
    expect(screen.getByTestId('withdrawal-contract')).toHaveTextContent(/Blackjack Trainer Pro, yearly subscription, since/)

    fireEvent.change(screen.getByTestId('withdrawal-name'), { target: { value: '  Anna  B. Muster ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm withdrawal' }))

    await waitFor(() => expect(screen.getByTestId('withdrawal-receipt')).toBeInTheDocument())
    expect(submitWithdrawal).toHaveBeenCalledWith({ name: 'Anna B. Muster', email: 'anna@example.ch' })
    expect(screen.getByText('Withdrawal received')).toBeInTheDocument()
    expect(screen.getByTestId('withdrawal-received')).toHaveTextContent('2026-12-01 14:03:22 UTC')
    expect(screen.getByTestId('withdrawal-email-sent')).toHaveTextContent('anna@example.ch')
    expect(screen.getByTestId('withdrawal-print')).toBeInTheDocument()
  })

  it('asks to save or print the receipt when the e-mail did not go out', async () => {
    subscribed(3)
    submitWithdrawal.mockResolvedValue({ status: 'recorded', receipt: { ...RECEIPT, emailSent: false } })
    renderAt('/account#withdraw')
    fireEvent.click(screen.getByRole('button', { name: 'Confirm withdrawal' }))
    await waitFor(() => expect(screen.getByTestId('withdrawal-email-not-sent')).toHaveTextContent(/save or print/))
  })

  it('refuses an empty name or a malformed e-mail before sending anything', () => {
    renderAt('/account#withdraw')
    fireEvent.change(screen.getByTestId('withdrawal-name'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm withdrawal' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter your name.')
    fireEvent.change(screen.getByTestId('withdrawal-name'), { target: { value: 'Anna' } })
    fireEvent.change(screen.getByTestId('withdrawal-email'), { target: { value: 'anna@' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm withdrawal' }))
    expect(screen.getByRole('alert')).toHaveTextContent('valid e-mail')
    expect(submitWithdrawal).not.toHaveBeenCalled()
  })

  it('says a withdrawal by e-mail is just as valid when the request fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    submitWithdrawal.mockRejectedValue(new Error('Failed to send a request to the Edge Function'))
    renderAt('/account#withdraw')
    fireEvent.click(screen.getByRole('button', { name: 'Confirm withdrawal' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/info@impact-consult\.ch.*just as valid/))
    expect(screen.queryByText(/Edge Function/)).toBeNull()
  })

  it('names the e-mail route when no subscription is found', async () => {
    submitWithdrawal.mockResolvedValue({ status: 'no_contract' })
    renderAt('/account#withdraw')
    fireEvent.click(screen.getByRole('button', { name: 'Confirm withdrawal' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/no subscription.*info@impact-consult\.ch/))
  })

  it('shows a receipt already on record after a reload, even outside the period', async () => {
    loadMyWithdrawals.mockResolvedValue([RECEIPT])
    renderAt()
    await waitFor(() => expect(screen.getByTestId('withdrawal-receipt')).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: /Withdraw from contract/ })).toBeNull()
  })
})
