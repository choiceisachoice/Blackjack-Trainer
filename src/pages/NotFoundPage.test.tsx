import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { NotFoundPage } from './NotFoundPage'
import { setLocale } from '../i18n'

/**
 * The page behind a broken link. Until 2 Dec 2026 an unknown address was
 * silently swapped for the landing; it has to say what happened and offer
 * the way on, in the reader's language.
 */
afterEach(async () => {
  cleanup()
  await setLocale('en')
})

const renderPage = () => render(<MemoryRouter><NotFoundPage /></MemoryRouter>)

describe('NotFoundPage', () => {
  it('says the page does not exist and names it in the tab', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'This page does not exist' })).toBeInTheDocument()
    expect(document.title).toMatch(/^Page not found/)
  })

  it('offers home, the theory, the chart and the trainer', () => {
    renderPage()
    const nav = screen.getByRole('navigation', { name: 'This page does not exist' })
    const hrefs = within(nav).getAllByRole('link').map(a => a.getAttribute('href'))
    expect(hrefs).toEqual(['/', '/learn', '/strategy-chart', '/app'])
  })

  it('speaks the reader’s language', async () => {
    await setLocale('de')
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Diese Seite gibt es nicht' })).toBeInTheDocument()
    expect(document.title).toMatch(/^Seite nicht gefunden/)
  })
})
