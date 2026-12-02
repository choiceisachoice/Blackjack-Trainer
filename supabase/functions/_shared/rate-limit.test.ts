import { describe, it, expect, vi } from 'vitest'
import { isRateLimited, RATE_LIMITS, type RpcClient } from './rate-limit'

const client = (answer: { data: unknown; error: { message: string; code?: string } | null } | Error): RpcClient & { rpc: ReturnType<typeof vi.fn> } => ({
  rpc: vi.fn(() => (answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer))),
})

describe('isRateLimited', () => {
  it('passes the bucket’s own limit to the database', async () => {
    const c = client({ data: true, error: null })
    await isRateLimited(c, 'u1', 'withdraw')
    expect(c.rpc).toHaveBeenCalledWith('consume_rate_limit', {
      p_user: 'u1', p_bucket: 'withdraw', p_max: RATE_LIMITS.withdraw.max, p_window_seconds: RATE_LIMITS.withdraw.windowSeconds,
    })
  })

  it('is not limited while the database says within the limit', async () => {
    await expect(isRateLimited(client({ data: true, error: null }), 'u1', 'checkout')).resolves.toBe(false)
  })

  it('is limited when the database says over', async () => {
    await expect(isRateLimited(client({ data: false, error: null }), 'u1', 'checkout')).resolves.toBe(true)
  })

  it('fails open when the migration is not applied yet', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(isRateLimited(client({ data: null, error: { code: 'PGRST202', message: 'not found' } }), 'u1', 'checkout')).resolves.toBe(false)
    expect(err).toHaveBeenCalled()
    err.mockRestore()
  })

  it('fails open when the call throws', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(isRateLimited(client(new Error('network')), 'u1', 'portal')).resolves.toBe(false)
    err.mockRestore()
  })

  it('keeps every limit far above what a person does', () => {
    // A buyer who opens checkout, goes back, changes plan and tries again a
    // few times must never see a refusal.
    expect(RATE_LIMITS.checkout.max).toBeGreaterThanOrEqual(10)
    expect(RATE_LIMITS.subscription.max).toBeGreaterThanOrEqual(30)
  })
})
