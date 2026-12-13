import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AUTH_FIELD } from './auth-field'
import { PasswordInput } from './PasswordInput'
import { AuthPage } from './AuthPage'

describe('the auth forms\' field', () => {
  it('is 16px on a phone, so iOS Safari does not zoom the page on focus', () => {
    expect(AUTH_FIELD.split(' ')).toContain('max-sm:text-base')
  })

  it('gives e-mail, name and password the same box', () => {
    render(<AuthPage initialMode="signup" />)
    const shape = (el: HTMLElement) => AUTH_FIELD.split(' ').every(c => el.classList.contains(c))
    expect(shape(screen.getByTestId('auth-email'))).toBe(true)
    expect(shape(screen.getByTestId('auth-password'))).toBe(true)
    expect(shape(screen.getByPlaceholderText('cardcounter'))).toBe(true)
  })

  it('keeps room for the eye in the password box', () => {
    render(<PasswordInput value="" onChange={() => {}} autoComplete="new-password" testId="pw" shown={false} onToggle={() => {}} />)
    expect(screen.getByTestId('pw').classList.contains('pr-11')).toBe(true)
  })
})
