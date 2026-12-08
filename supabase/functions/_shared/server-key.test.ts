import { describe, it, expect } from 'vitest'
import { serverKeys, hasServerKey } from './server-key'

const SECRETS = JSON.stringify({ default: 'sb_secret_abc123' })
const LEGACY = 'eyJhbGciOiJIUzI1NiJ9.service.role'

describe('serverKeys', () => {
  it('collects the new secret keys and the legacy service-role key', () => {
    expect(serverKeys(SECRETS, LEGACY)).toEqual(['sb_secret_abc123', LEGACY])
  })

  it('takes every named secret key', () => {
    expect(serverKeys(JSON.stringify({ default: 'a', automations: 'b' }), undefined)).toEqual(['a', 'b'])
  })

  it('ignores a malformed or empty value', () => {
    expect(serverKeys('not json', undefined)).toEqual([])
    expect(serverKeys(undefined, '')).toEqual([])
    expect(serverKeys(JSON.stringify({ default: '' }), undefined)).toEqual([])
  })
})

describe('hasServerKey', () => {
  const keys = serverKeys(SECRETS, LEGACY)

  it('accepts the new secret key on the apikey header (dashboard "Add secret key")', () => {
    expect(hasServerKey('sb_secret_abc123', null, keys)).toBe(true)
  })

  it('accepts the legacy service-role key as a bearer token', () => {
    expect(hasServerKey(null, `Bearer ${LEGACY}`, keys)).toBe(true)
  })

  it('refuses a wrong key, a missing key and a user token', () => {
    expect(hasServerKey('sb_secret_wrong0', null, keys)).toBe(false)
    expect(hasServerKey(null, null, keys)).toBe(false)
    expect(hasServerKey('', 'Bearer ', keys)).toBe(false)
    expect(hasServerKey('sb_publishable_xyz', 'Bearer eyJ.user.jwt', keys)).toBe(false)
  })

  it('lets nobody in when the project has no keys configured', () => {
    expect(hasServerKey('', '', [])).toBe(false)
    expect(hasServerKey('anything', null, [])).toBe(false)
  })
})
