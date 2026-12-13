import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CountingPracticePage } from './CountingPracticePage'
import { LOCALES } from '../i18n/locales'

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
  AnimatePresence: ({ children }: React.PropsWithChildren) => <>{children}</>,
  useReducedMotion: () => false,
}))

afterEach(cleanup)

const renderPage = () => render(<MemoryRouter><CountingPracticePage /></MemoryRouter>)

describe('CountingPracticePage', () => {
  it('has the searched words in its h1 and its own head', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Card Counting Practice')
    expect(document.title).toMatch(/card counting practice/i)
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href'))
      .toBe('https://black-jack-training.com/card-counting-practice')
  })

  it('puts the drill on the page, ready to deal', () => {
    renderPage()
    expect(screen.getByTestId('practice-start')).toBeInTheDocument()
  })

  it('explains Hi-Lo under the drill and links to the chapter and the free hands', () => {
    renderPage()
    const howTo = screen.getByTestId('practice-howto')
    expect(howTo).toHaveTextContent(/2, 3, 4, 5 and 6 count \+1/)
    expect(howTo).toHaveTextContent(/Tens, picture cards and aces count −1/)
    expect(screen.getByTestId('howto-hilo')).toHaveAttribute('href', '/learn/hi-lo-system')
    expect(screen.getByTestId('howto-try')).toHaveAttribute('href', '/try')
    const words = howTo.textContent!.split(/\s+/).filter(Boolean).length
    expect(words).toBeGreaterThan(150)
    expect(words).toBeLessThan(260)
  })

  it('describes itself as a free web application with a breadcrumb', () => {
    renderPage()
    const json = JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent!)
    const [app, crumbs] = json['@graph']
    expect(app['@type']).toBe('WebApplication')
    expect(app.name).toBe('Card Counting Practice')
    expect(app.offers.price).toBe('0')
    expect(crumbs['@type']).toBe('BreadcrumbList')
  })

  it('keeps the way in of every public page and links the tools from the footer', () => {
    renderPage()
    expect(screen.getByTestId('learn-start')).toHaveAttribute('href', '/login?mode=signup')
    expect(screen.getByTestId('footer-practice')).toHaveAttribute('href', '/card-counting-practice')
    expect(screen.getByTestId('footer-calculator')).toHaveAttribute('href', '/true-count-calculator')
  })
})

describe('the tool pages’ heads, in every language', () => {
  it.each(LOCALES)('fit a search result in %s', async locale => {
    const bundle = (await import(`../i18n/messages/${locale}.json`)).default as {
      meta: { pages: Record<string, { title: string; description: string }> }
    }
    for (const page of ['card-counting-practice', 'true-count-calculator']) {
      const { title, description } = bundle.meta.pages[page]
      expect(title.length, `${locale} ${page} title`).toBeLessThanOrEqual(60)
      expect(description.length, `${locale} ${page} description`).toBeGreaterThanOrEqual(120)
      expect(description.length, `${locale} ${page} description`).toBeLessThanOrEqual(155)
    }
  })
})
