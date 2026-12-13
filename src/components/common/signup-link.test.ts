import { describe, it, expect } from 'vitest'
import { SIGNUP_LINK } from './signup-link'

describe('SIGNUP_LINK', () => {
  it('opens /login on the sign-up side, by a query the page reads without a script', () => {
    expect(SIGNUP_LINK.pathname).toBe('/login')
    expect(new URLSearchParams(SIGNUP_LINK.search).get('mode')).toBe('signup')
  })
})
