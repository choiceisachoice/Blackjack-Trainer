import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TrueCountCalculatorPage } from './TrueCountCalculatorPage'

afterEach(cleanup)

const renderPage = () => render(<MemoryRouter><TrueCountCalculatorPage /></MemoryRouter>)

describe('TrueCountCalculatorPage', () => {
  it('has the searched words in its h1 and its own head', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('True Count Calculator')
    expect(document.title).toMatch(/true count calculator/i)
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href'))
      .toBe('https://black-jack-training.com/true-count-calculator')
  })

  it('shows an answer on arrival', () => {
    renderPage()
    expect(screen.getByTestId('tc-value')).toHaveTextContent('+2')
  })

  it('explains the division under the calculator and links to the chapters and the drill', () => {
    renderPage()
    const howTo = screen.getByTestId('tc-howto')
    expect(howTo).toHaveTextContent(/running count ÷ decks remaining/)
    expect(screen.getByTestId('howto-bet-spread')).toHaveAttribute('href', '/learn/bet-spread')
    expect(screen.getByTestId('howto-true-count')).toHaveAttribute('href', '/learn/true-count')
    expect(screen.getByTestId('howto-practice')).toHaveAttribute('href', '/card-counting-practice')
    const words = howTo.textContent!.split(/\s+/).filter(Boolean).length
    expect(words).toBeGreaterThan(150)
    expect(words).toBeLessThan(260)
  })

  it('describes itself as a free web application with a breadcrumb', () => {
    renderPage()
    const json = JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent!)
    const [app, crumbs] = json['@graph']
    expect(app['@type']).toBe('WebApplication')
    expect(app.name).toBe('True Count Calculator')
    expect(app.isAccessibleForFree).toBe(true)
    expect(crumbs.itemListElement[0].item).toBe('https://black-jack-training.com/')
  })
})
