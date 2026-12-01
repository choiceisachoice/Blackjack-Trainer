import { describe, it, expect } from 'vitest'
import { withdrawalWindow } from './withdrawal-window'

const at = (iso: string) => Date.parse(iso)

describe('withdrawalWindow', () => {
  it('is open on a yearly subscription bought 13 days ago', () => {
    const w = withdrawalWindow('active', at('2027-11-28T09:00:00Z'), at('2026-12-11T09:00:00Z'))
    expect(w).toEqual({ open: true, plan: 'yearly', startedAtMs: at('2026-11-28T09:00:00Z') })
  })

  it('is open on a monthly subscription bought 10 days ago', () => {
    const w = withdrawalWindow('active', at('2026-12-28T09:00:00Z'), at('2026-12-08T09:00:00Z'))
    expect(w).toMatchObject({ open: true, plan: 'monthly', startedAtMs: at('2026-11-28T09:00:00Z') })
  })

  it('stays open through the end of the 14th day after conclusion', () => {
    expect(withdrawalWindow('active', at('2027-11-28T09:00:00Z'), at('2026-12-13T08:00:00Z')).open).toBe(true)
  })

  it('closes after that', () => {
    expect(withdrawalWindow('active', at('2027-11-28T09:00:00Z'), at('2026-12-14T09:00:00Z')).open).toBe(false)
    expect(withdrawalWindow('active', at('2026-12-28T09:00:00Z'), at('2026-12-20T09:00:00Z')).open).toBe(false)
  })

  it('stays open after a cancellation at period end (still active) and while trialing or past due', () => {
    for (const status of ['trialing', 'past_due']) {
      expect(withdrawalWindow(status, at('2027-11-28T09:00:00Z'), at('2026-12-01T09:00:00Z')).open).toBe(true)
    }
  })

  it('is closed without a subscription or a period end', () => {
    expect(withdrawalWindow('free', null, Date.now()).open).toBe(false)
    expect(withdrawalWindow('canceled', at('2027-11-28T09:00:00Z'), at('2026-12-01T09:00:00Z')).open).toBe(false)
    expect(withdrawalWindow('active', null, Date.now()).open).toBe(false)
    expect(withdrawalWindow('active', at('2026-01-01T00:00:00Z'), at('2026-02-01T00:00:00Z')).open).toBe(false)
  })
})
