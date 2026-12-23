import { describe, it, expect } from 'vitest'
import { acceptUrlSession, hasStoredSession } from './url-session'

const at = (path: string) => new URL(`https://example.com${path}`)
const TOKENS = { access_token: 'a', refresh_token: 'r' }

describe('acceptUrlSession', () => {
  it('ignores tokens in a link when somebody is signed in already', () => {
    expect(acceptUrlSession(at('/app'), TOKENS, true)).toBe(false)
    expect(acceptUrlSession(at('/login'), TOKENS, true)).toBe(false)
  })

  it('lets the reset link through, in every language', () => {
    expect(acceptUrlSession(at('/reset-password'), TOKENS, true)).toBe(true)
    expect(acceptUrlSession(at('/de/reset-password/'), TOKENS, true)).toBe(true)
    expect(acceptUrlSession(at('/app/reset-password'), TOKENS, true)).toBe(false)
  })

  it('lets a signed-out visitor confirm an address', () => {
    expect(acceptUrlSession(at('/app'), TOKENS, false)).toBe(true)
  })

  it('does nothing for an ordinary address', () => {
    expect(acceptUrlSession(at('/app?checkout=success'), { checkout: 'success' }, false)).toBe(false)
  })

  it('still reads the error of an expired link', () => {
    expect(acceptUrlSession(at('/reset-password'), { error_description: 'expired' }, false)).toBe(true)
  })
})

describe('hasStoredSession', () => {
  const store = (...keys: string[]) => ({ length: keys.length, key: (i: number) => keys[i] ?? null })

  it('finds the stored sign-in and nothing else', () => {
    expect(hasStoredSession(store('bjt_level_xp', 'sb-abc-auth-token'))).toBe(true)
    expect(hasStoredSession(store('bjt_level_xp', 'sb-abc-auth-token-code-verifier'))).toBe(false)
  })

  it('says no where storage is blocked', () => {
    expect(hasStoredSession({ get length(): number { throw new Error('blocked') }, key: () => null })).toBe(false)
  })
})
