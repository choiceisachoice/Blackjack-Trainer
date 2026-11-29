import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { StrategyChartPublicPage } from './StrategyChartPublicPage'
import { readFileSync } from 'node:fs'
import path from 'node:path'

/** The print sheet as text; Vitest hands CSS imports over empty. */
const printCss = readFileSync(path.join(process.cwd(), 'src/pages/strategy-chart-print.css'), 'utf8')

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

const renderPage = () => render(<MemoryRouter><StrategyChartPublicPage /></MemoryRouter>)

describe('StrategyChartPublicPage', () => {
  it('shows the chart without a login, with its own head', () => {
    renderPage()
    expect(screen.getByTestId('strategy-chart-public')).toBeInTheDocument()
    // The chart's rows: hard totals down to soft hands and pairs.
    expect(document.body.textContent).toMatch(/16/)
    expect(document.body.textContent).toMatch(/A,8|A-8|A8/)
    expect(document.title).toMatch(/strategy chart/i)
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://black-jack-training.com/strategy-chart')
  })

  it('links to the chapters that explain it', () => {
    renderPage()
    expect(screen.getByTestId('chart-to-basic')).toHaveAttribute('href', '/learn/basic-strategy')
    expect(screen.getByTestId('chart-to-deviations')).toHaveAttribute('href', '/learn/illustrious-18-fab-4')
  })

  it('keeps the way in and the way home of every public page', () => {
    renderPage()
    expect(screen.getByTestId('learn-start')).toHaveAttribute('href', '/login?mode=signup')
    expect(screen.getByTestId('learn-home')).toHaveAttribute('href', '/')
  })
  it('carries the searched term in its h1 and title', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Blackjack Strategy Chart')
    expect(document.title.length).toBeLessThanOrEqual(60)
    const description = document.head.querySelector('meta[name="description"]')?.getAttribute('content') ?? ''
    expect(description.length).toBeGreaterThanOrEqual(120)
    expect(description.length).toBeLessThanOrEqual(155)
  })

  it('explains how to read the chart and answers the common questions', () => {
    renderPage()
    const read = screen.getByTestId('chart-how-to-read')
    expect(read).toHaveTextContent(/How to read the chart/)
    expect(read).toHaveTextContent(/S17 or H17/)
    // The deviations paragraph links to the chapter and to Pro.
    expect(read.querySelector('a[href="/learn/illustrious-18-fab-4"]')).not.toBeNull()
    expect(read.querySelector('a[href="/#pricing"]')).not.toBeNull()
    expect(read.textContent!.split(/\s+/).length).toBeGreaterThan(250)
    expect(screen.getByTestId('chart-faq').querySelectorAll('h3')).toHaveLength(4)
    expect(screen.getByTestId('chart-summary').querySelectorAll('li')).toHaveLength(7)
  })

  it('prints: a button that opens the print dialog and a sheet of its own', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    renderPage()
    fireEvent.click(screen.getByTestId('chart-print'))
    expect(print).toHaveBeenCalledOnce()
    print.mockRestore()
    expect(printCss).toMatch(/@media print/)
    expect(printCss).toMatch(/size: A4/)
    // Scoped: printing any other screen is unchanged.
    expect(printCss).toMatch(/\[data-testid="strategy-chart-public"\] \[data-testid="chart-cell"\]/)
    // The address on the sheet, so a printed copy leads back.
    expect(document.querySelector('[data-chart-print-footer]')?.textContent).toMatch(/black-jack-training\.com\/strategy-chart/)
  })
})
