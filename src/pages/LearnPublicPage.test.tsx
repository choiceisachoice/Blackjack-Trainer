import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LearnPublicPage } from './LearnPublicPage'

// The signed-out bar: a build without a cloud counts as signed in (see `PublicHeader`).
vi.mock('../store/auth-store', async importOriginal => ({
  ...(await importOriginal<typeof import('../store/auth-store')>()),
  isSupabaseConfigured: true,
}))

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: React.PropsWithChildren<Record<string, unknown>>) => {
      const { initial, animate, exit, transition, ...rest } = props
      return <div {...rest}>{children}</div>
    },
  },
  useReducedMotion: () => false,
}))

afterEach(cleanup)

const renderPage = () => render(<MemoryRouter><LearnPublicPage /></MemoryRouter>)

describe('LearnPublicPage', () => {
  it('shows the same Learn content the app shows', () => {
    renderPage()
    expect(screen.getByTestId('learn-page')).toBeInTheDocument()
    expect(screen.getByTestId('blackjack-basics')).toBeInTheDocument()
  })

  it('shows every topic open and without a toggle, because a collapsed topic is invisible to a crawler', () => {
    renderPage()
    for (const id of ['what-is-counting', 'hi-lo', 'true-count', 'basic-strategy', 'deviations', 'i18-fab4', 'bet-spread', 'deck-estimation']) {
      const card = screen.getByTestId(`topic-${id}`)
      // A card, not an accordion: nothing to collapse, so the summary and
      // the way into the chapter cannot be tapped away.
      expect(card.tagName, id).toBe('DIV')
      expect(card.querySelector('button'), id).toBeNull()
      expect(card.querySelector('p')?.textContent?.length, id).toBeGreaterThan(40)
    }
    expect(document.body.textContent).not.toMatch(/Tap any topic to open it/)
    expect(document.body.textContent).toMatch(/one chapter each/)
    // The prose itself is in the DOM, not just the headings.
    expect(document.body.textContent).toMatch(/running count/i)
    expect(document.body.textContent).toMatch(/illustrious 18/i)
  })

  it('links every topic to its own chapter page rather than repeating the chapter', () => {
    renderPage()
    expect(screen.getByTestId('read-hi-lo')).toHaveAttribute('href', '/learn/hi-lo-system')
    // The title is the link: the most obvious thing to click leads to the chapter.
    expect(screen.getByRole('link', { name: 'The Hi-Lo count' })).toBe(screen.getByTestId('read-hi-lo'))
    expect(screen.getByTestId('read-i18-fab4')).toHaveAttribute('href', '/learn/illustrious-18-fab-4')
    expect(screen.queryByTestId('table-i18')).not.toBeInTheDocument()
  })

  it('gives each topic an anchor', () => {
    renderPage()
    expect(document.getElementById('hi-lo')).not.toBeNull()
    expect(document.getElementById('true-count')).not.toBeNull()
  })

  it('sets its own title and canonical', () => {
    renderPage()
    expect(document.title).toMatch(/learn/i)
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://black-jack-training.com/learn')
  })

  it('offers a way in and a way home', () => {
    renderPage()
    expect(screen.getByTestId('learn-start')).toHaveAttribute('href', '/login?mode=signup')
    expect(screen.getByTestId('learn-home')).toHaveAttribute('href', '/')
  })
})
