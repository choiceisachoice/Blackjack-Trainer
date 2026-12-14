import { beforeEach, describe, expect, it, vi } from 'vitest'

const { limit, rpc } = vi.hoisted(() => ({ limit: vi.fn(), rpc: vi.fn() }))
vi.mock('./client', () => {
  const client = { from: () => ({ select: () => ({ limit }) }), rpc }
  return { supabase: client, isSupabaseConfigured: true, requireSupabase: () => client }
})

import { fetchReminderOn, reminderTokenFrom, setReminderOn, stopReminder } from './practice-reminder'

const token = '3f2b8c1e-0000-4000-8000-1234567890ab'

beforeEach(() => {
  limit.mockReset()
  rpc.mockReset().mockResolvedValue({ error: null })
})

describe('whether the reminder is on', () => {
  it('a row means on, none means off', async () => {
    limit.mockResolvedValueOnce({ data: [{ user_id: 'u' }], error: null })
    expect(await fetchReminderOn()).toBe(true)
    limit.mockResolvedValueOnce({ data: [], error: null })
    expect(await fetchReminderOn()).toBe(false)
  })

  it('is unknown, not off, when the database cannot say', async () => {
    limit.mockResolvedValueOnce({ data: null, error: { code: 'PGRST205' } })
    expect(await fetchReminderOn()).toBeNull()
    limit.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    expect(await fetchReminderOn()).toBeNull()
  })
})

describe('switching it', () => {
  it('sends the language the mails should be in', async () => {
    await setReminderOn(true)
    expect(rpc).toHaveBeenCalledWith('set_practice_reminder', { p_on: true, p_locale: 'en' })
  })

  it('throws when it was not saved', async () => {
    rpc.mockResolvedValue({ error: new Error('down') })
    await expect(setReminderOn(false)).rejects.toThrow('down')
    await expect(stopReminder(token)).rejects.toThrow('down')
  })
})

it('reads the token out of the link, and nothing else', () => {
  expect(reminderTokenFrom(`#${token}`)).toBe(token)
  for (const bad of ['', '#', '#abc', `#${token}x`]) expect(reminderTokenFrom(bad)).toBeNull()
})
