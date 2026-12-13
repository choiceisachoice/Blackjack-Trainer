import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import '../../i18n'

const auth = vi.hoisted(() => ({ status: 'signedOut' as string, configured: true }))
vi.mock('../../store/auth-store', () => ({
  useAuthStore: (selector: (s: { status: string }) => unknown) => selector({ status: auth.status }),
  get isSupabaseConfigured() { return auth.configured },
}))

import { PublicHeader } from './PublicHeader'

beforeEach(() => { auth.status = 'signedOut'; auth.configured = true })
afterEach(cleanup)

const bar = () => within(screen.getByTestId('public-header'))
const show = (props: Parameters<typeof PublicHeader>[0] = {}) => render(<MemoryRouter><PublicHeader {...props} /></MemoryRouter>)

describe('PublicHeader', () => {
  it('signed out: the way home, Sign in and a "Start free" that opens sign-up', () => {
    show()
    expect(screen.getByTestId('learn-home')).toHaveAttribute('href', '/')
    expect(screen.getByTestId('learn-start')).toHaveAttribute('href', '/login?mode=signup')
    expect(bar().getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login')
    expect(screen.queryByTestId('public-open-app')).toBeNull()
  })

  it('signed in: one "Open app" link instead of Sign in and Start free', () => {
    auth.status = 'signedIn'
    show()
    expect(screen.getByTestId('public-open-app')).toHaveAttribute('href', '/app')
    expect(screen.queryByTestId('learn-start')).toBeNull()
    expect(bar().queryByRole('link', { name: /sign in/i })).toBeNull()
    fireEvent.click(screen.getByTestId('public-menu'))
    expect(within(screen.getByTestId('public-menu-panel')).queryByRole('link', { name: /sign in/i })).toBeNull()
  })

  it('a build without a cloud counts as signed in, like the landing always did', () => {
    auth.configured = false
    show()
    expect(screen.getByTestId('public-open-app')).toBeInTheDocument()
  })

  /*
    The row is 879px in French: inline links from `lg` only, the menu below
    it, and the short label on the button below `sm`. jsdom lays nothing out,
    so the classes are the contract here; the widths are measured in a
    browser (audit 12 Dec 2026: every public page scrolled sideways at
    640–878px in five languages).
  */
  it('keeps the links behind the menu until lg and shortens the button below sm', () => {
    show({ anchors: [{ href: '#pricing', label: 'Pricing' }] })
    for (const name of [/^pricing$/i, /^learn$/i, /^strategy$/i, /sign in/i]) {
      const link = bar().getByRole('link', { name })
      expect(link.className).toContain('hidden')
      expect(link.className).toContain('lg:inline-flex')
      expect(link.className).not.toMatch(/(^|\s)(sm|md):inline/)
    }
    expect(screen.getByTestId('public-menu').parentElement!.className).toContain('lg:hidden')
    const [short, full] = Array.from(screen.getByTestId('learn-start').querySelectorAll('span'))
    expect(short.className).toContain('sm:hidden')
    expect(full.className).toContain('max-sm:hidden')
    expect(screen.getByTestId('learn-start').className).toContain('whitespace-nowrap')
  })

  it('lists the page\'s own sections in the menu, before Learn', () => {
    const onClick = vi.fn()
    show({ anchors: [{ href: '#features', label: 'Features', onClick }] })
    fireEvent.click(screen.getByTestId('public-menu'))
    const links = Array.from(screen.getByTestId('public-menu-panel').querySelectorAll('a')).map(a => a.getAttribute('href'))
    expect(links).toEqual(['#features', '/learn', '/strategy-chart', '/login'])
    fireEvent.click(within(screen.getByTestId('public-menu-panel')).getByText('Features'))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('public-menu-panel')).toBeNull()
  })

  it('minimal: only the way home and the language menu', () => {
    show({ minimal: true, sticky: false })
    expect(screen.getByTestId('learn-home')).toHaveAttribute('href', '/')
    expect(screen.getByTestId('language-switcher')).toBeInTheDocument()
    expect(bar().getAllByRole('link')).toHaveLength(1)
    expect(screen.queryByTestId('public-menu')).toBeNull()
    expect(screen.getByTestId('public-header').className).not.toContain('sticky')
  })

  it('makes the language button 40px on a phone', () => {
    show()
    expect(screen.getByTestId('language-switcher').className).toContain('max-sm:h-10')
  })
})
