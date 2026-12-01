import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, it, expect, beforeEach } from 'vitest'
import { WithdrawalNotice } from './WithdrawalNotice'
import { useAuthStore } from '../../store/auth-store'

describe('WithdrawalNotice (under the Terms)', () => {
  beforeEach(() => cleanup())

  it('signed out (and prerendered): explains the button and the e-mail route', () => {
    useAuthStore.setState({ user: null })
    render(<MemoryRouter><WithdrawalNotice /></MemoryRouter>)
    expect(screen.getByTestId('terms-withdrawal-signed-out')).toHaveTextContent(/sign in.*Withdraw from contract.*info@impact-consult\.ch/)
    expect(screen.queryByTestId('terms-withdrawal-link')).toBeNull()
  })

  it('signed in: links straight to the withdrawal function in the account', () => {
    useAuthStore.setState({ user: { id: 'u-1', email: 'a@b.ch' } as never })
    render(<MemoryRouter><WithdrawalNotice /></MemoryRouter>)
    expect(screen.getByTestId('terms-withdrawal-link')).toHaveAttribute('href', '/account#withdraw')
  })
})
