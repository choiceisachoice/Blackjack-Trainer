import { describe, it, expect, beforeEach, vi } from 'vitest'

const { invoke, from } = vi.hoisted(() => ({
  invoke: vi.fn<(name: string, opts?: unknown) => Promise<{ data: unknown; error: unknown }>>(),
  from: vi.fn(),
}))

vi.mock('./client', () => ({
  isSupabaseConfigured: true,
  requireSupabase: () => ({ functions: { invoke }, from }),
}))

import { loadMyWithdrawals, submitWithdrawal } from './withdrawal'

const RECEIPT = {
  id: 'w-1', name: 'Anna', email: 'anna@example.ch', contractRef: 'sub_1', plan: 'yearly',
  subscriptionStartedAt: '2026-11-28T09:00:00Z', receivedAt: '2026-12-01T14:03:22Z', emailSent: true,
}

describe('submitWithdrawal', () => {
  beforeEach(() => invoke.mockReset())

  it('sends only the name, the e-mail and the language — never a contract or an amount', async () => {
    invoke.mockResolvedValue({ data: { status: 'recorded', receipt: RECEIPT }, error: null })
    await submitWithdrawal({ name: 'Anna', email: 'anna@example.ch' })
    const [fn, opts] = invoke.mock.calls[0] as [string, { body: Record<string, unknown> }]
    expect(fn).toBe('withdraw-contract')
    expect(Object.keys(opts.body).sort()).toEqual(['email', 'locale', 'name'])
  })

  it('returns the receipt for a new and for a repeated withdrawal', async () => {
    invoke.mockResolvedValue({ data: { status: 'recorded', receipt: RECEIPT }, error: null })
    expect(await submitWithdrawal({ name: 'Anna', email: 'anna@example.ch' })).toEqual({ status: 'recorded', receipt: RECEIPT })
    invoke.mockResolvedValue({ data: { status: 'existing', receipt: { ...RECEIPT, emailSent: false } }, error: null })
    expect(await submitWithdrawal({ name: 'Anna', email: 'anna@example.ch' }))
      .toEqual({ status: 'existing', receipt: { ...RECEIPT, emailSent: false } })
  })

  it('passes "no contract" and validation answers through as values', async () => {
    invoke.mockResolvedValue({ data: { status: 'no_contract' }, error: null })
    expect(await submitWithdrawal({ name: 'A', email: 'a@b.ch' })).toEqual({ status: 'no_contract' })
    invoke.mockResolvedValue({ data: { status: 'invalid', error: 'invalid_email' }, error: null })
    expect(await submitWithdrawal({ name: 'A', email: 'x' })).toEqual({ status: 'invalid', error: 'invalid_email' })
  })

  it('throws on a transport failure or an answer it does not understand', async () => {
    invoke.mockResolvedValue({ data: null, error: new Error('Failed to send a request to the Edge Function') })
    await expect(submitWithdrawal({ name: 'A', email: 'a@b.ch' })).rejects.toThrow(/Failed to send/)
    invoke.mockResolvedValue({ data: { status: 'recorded' }, error: null })
    await expect(submitWithdrawal({ name: 'A', email: 'a@b.ch' })).rejects.toThrow(/Unexpected/)
  })
})

describe('loadMyWithdrawals', () => {
  function chain(result: { data: unknown; error: unknown }) {
    const order = vi.fn().mockResolvedValue(result)
    const select = vi.fn().mockReturnValue({ order })
    from.mockReturnValue({ select })
    return { select, order }
  }

  it('maps the rows RLS lets the user read', async () => {
    const { order } = chain({
      data: [{
        id: 'w-1', name: 'Anna', email: 'anna@example.ch', contract_ref: 'sub_1', plan: 'yearly',
        subscription_started_at: '2026-11-28T09:00:00Z', received_at: '2026-12-01T14:03:22Z', email_sent: true,
      }],
      error: null,
    })
    expect(await loadMyWithdrawals()).toEqual([RECEIPT])
    expect(from).toHaveBeenCalledWith('contract_withdrawals')
    expect(order).toHaveBeenCalledWith('received_at', { ascending: false })
  })

  it('answers an empty list when the read fails (the table is not there yet)', async () => {
    chain({ data: null, error: { message: 'relation does not exist' } })
    expect(await loadMyWithdrawals()).toEqual([])
  })
})

describe('loadMyWithdrawals — a client that throws', () => {
  it('answers an empty list instead of an unhandled rejection', async () => {
    from.mockImplementation(() => { throw new Error('offline') })
    await expect(loadMyWithdrawals()).resolves.toEqual([])
  })
})
