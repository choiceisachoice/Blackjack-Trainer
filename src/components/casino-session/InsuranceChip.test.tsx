import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InsuranceChip } from './InsuranceChip'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

const chip = () => screen.queryByTestId('insurance-chip')

describe('the insurance on the felt', () => {
  it('is not there for a hand that was not insured', () => {
    render(<InsuranceChip bet={{ stake: 0, outcome: null }} />)
    expect(chip()).toBeNull()
  })

  it('lies there with what it cost, cents included', () => {
    render(<InsuranceChip bet={{ stake: 12.5, outcome: null }} />)
    expect(chip()!.textContent).toMatch(/\$12[.,]50/)
  })

  it('waits before the dealer settles it, then pays two to one', () => {
    render(<InsuranceChip bet={{ stake: 50, outcome: 'win' }} />)
    expect(chip()!.textContent).toBe('$50')
    act(() => { vi.advanceTimersByTime(1200) })
    expect(chip()!.textContent).toBe('$100+$100')
    expect(chip()!.dataset.outcome).toBe('win')
  })

  it('goes back to the dealer when the side bet is lost', () => {
    render(<InsuranceChip bet={{ stake: 50, outcome: 'loss' }} />)
    expect(chip()!.getAttribute('aria-hidden')).toBeNull()
    act(() => { vi.advanceTimersByTime(1200) })
    expect(chip()!.dataset.outcome).toBe('loss')
    expect(chip()!.getAttribute('aria-hidden')).toBe('true')
  })
})
