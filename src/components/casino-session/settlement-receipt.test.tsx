import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { localeReady } from '../../i18n'
import { settlementReceipt } from './settlement-receipt'
import { SettlementReceipt } from './SettlementReceipt'

beforeAll(() => localeReady)
afterEach(cleanup)

const amounts = (r: ReturnType<typeof settlementReceipt>) => r?.map(l => l.amount)

describe('settlementReceipt', () => {
  it('takes an insured blackjack apart: 37.50 less 12.50 is 25', () => {
    const r = settlementReceipt([{ result: 'blackjack', profit: 37.5 }], [{ stake: 12.5, outcome: 'loss' }])
    expect(amounts(r)).toEqual([37.5, -12.5, 25])
  })

  it('shows a lost hand made whole by its insurance', () => {
    expect(amounts(settlementReceipt([{ result: 'loss', profit: -25 }], [{ stake: 12.5, outcome: 'win' }]))).toEqual([-25, 25, 0])
  })

  it('adds up several hands, insured or not', () => {
    const r = settlementReceipt(
      [{ result: 'win', profit: 25 }, { result: 'loss', profit: -25 }, { result: 'win', profit: 25 }],
      [{ stake: 12.5, outcome: 'loss' }, { stake: 0, outcome: 'loss' }, { stake: 12.5, outcome: 'loss' }],
    )
    expect(amounts(r)).toEqual([25, -25, 0])
    expect(r![0].labelKey).toBe('casino.table.hands')
  })

  it('has nothing to say without insurance or before the round is settled', () => {
    expect(settlementReceipt([{ result: 'win', profit: 25 }], [])).toBeNull()
    expect(settlementReceipt([{ result: 'win', profit: 25 }], [{ stake: 0, outcome: 'loss' }])).toBeNull()
    expect(settlementReceipt([], [{ stake: 12.5, outcome: 'loss' }])).toBeNull()
    expect(settlementReceipt([{ result: 'win', profit: 25 }], [{ stake: 12.5, outcome: null }])).toBeNull()
  })

  it('is written with its signs', () => {
    render(<SettlementReceipt lines={settlementReceipt([{ result: 'blackjack', profit: 37.5 }], [{ stake: 12.5, outcome: 'loss' }])!} />)
    expect(screen.getByTestId('receipt-main')).toHaveTextContent('Blackjack+$37.50')
    expect(screen.getByTestId('receipt-insurance').textContent).toMatch(/Insurance[-−]\$12\.50/)
    expect(screen.getByTestId('receipt-net')).toHaveTextContent('Net+$25')
  })
})
