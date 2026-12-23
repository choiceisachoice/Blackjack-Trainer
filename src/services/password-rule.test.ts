import { describe, it, expect } from 'vitest'
import { EXISTING_PASSWORD_MIN, NEW_PASSWORD_MIN } from './password-rule'

describe('password rule', () => {
  it('asks more of a new password than it does of an old one', () => {
    expect(NEW_PASSWORD_MIN).toBe(8)
    expect(EXISTING_PASSWORD_MIN).toBeLessThan(NEW_PASSWORD_MIN)
  })
})
