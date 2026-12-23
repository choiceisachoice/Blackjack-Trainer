import { describe, it, expect, afterEach, vi } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { acceptUrlSession, hasStoredSession } from './url-session'

/** The rule, run through the real Supabase client with a stand-in for the server. */

const part = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
const until = () => Math.floor(Date.now() / 1000) + 3600
const token = (sub: string) => `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub, exp: until() })}.c2ln`

/** Opens `path` with the stranger's tokens and says who is signed in afterwards. */
async function open(path: string, storedUser?: string): Promise<string | undefined> {
  if (storedUser) {
    localStorage.setItem('sb-demo-auth-token', JSON.stringify({
      access_token: token(storedUser), refresh_token: 'r', token_type: 'bearer',
      expires_in: 3600, expires_at: until(), user: { id: storedUser },
    }))
  }
  window.history.replaceState(null, '', `${path}#access_token=${token('stranger')}&refresh_token=x&expires_in=3600&token_type=bearer`)
  const client = createClient('https://demo.supabase.co', 'anon', {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: (url, params) => acceptUrlSession(url, params, hasStoredSession()),
    },
    global: { fetch: vi.fn(async () => new Response(JSON.stringify({ id: 'stranger' }), { status: 200, headers: { 'Content-Type': 'application/json' } })) },
  })
  const { data } = await client.auth.getSession()
  return data.session?.user.id
}

afterEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})

describe('a link that carries sign-in tokens', () => {
  it('does not move a signed-in reader into another account', async () => {
    expect(await open('/app', 'me')).toBe('me')
  })

  it('signs in a signed-out visitor', async () => {
    expect(await open('/app')).toBe('stranger')
  })

  it('works on the reset page even when somebody is signed in', async () => {
    expect(await open('/reset-password', 'me')).toBe('stranger')
  })
})
