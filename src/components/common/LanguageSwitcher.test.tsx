import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import i18next from 'i18next'
import { LanguageSwitcher } from './LanguageSwitcher'
import { LOCALES } from '../../i18n/locales'
import { MODE_SLUGS } from '../../hooks/use-mode-url'

/**
 * This control used to be a native `<select>`, which handed us keyboard
 * support, listbox semantics and a phone's own picker for nothing. Replacing
 * it with a custom panel means every one of those has to be re-earned by hand
 * — and a hand-built menu breaks quietly: it still looks right while being
 * unusable without a mouse.
 *
 * So these tests are the accessibility contract, not decoration. If the design
 * changes again, they are what says whether it is still usable.
 */
const setLocale = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('../../i18n', () => ({ setLocale }))
const hardNavigate = vi.hoisted(() => vi.fn<(url: string) => void>())
vi.mock('../../utils/hard-navigate', () => ({ hardNavigate }))

beforeEach(() => { setLocale.mockClear(); hardNavigate.mockClear() })
afterEach(async () => {
  cleanup()
  window.history.replaceState(null, '', '/')
  await i18next.changeLanguage('en')
})

const open = () => fireEvent.click(screen.getByTestId('language-switcher'))

describe('LanguageSwitcher', () => {
  it('announces itself as a collapsed listbox before it is opened', () => {
    render(<LanguageSwitcher />)
    const trigger = screen.getByTestId('language-switcher')
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('names the current language, so the button is not a mystery glyph', () => {
    render(<LanguageSwitcher />)
    // The trigger shows the code — "EN" — and a chevron. Without a label a
    // screen reader would read two characters and no purpose.
    expect(screen.getByTestId('language-switcher')).toHaveAccessibleName(/English/)
  })

  it('offers every language, each named in its own tongue', () => {
    render(<LanguageSwitcher />)
    open()
    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(LOCALES.length)
    expect(screen.getByTestId('language-option-de')).toHaveTextContent('Deutsch')
    expect(screen.getByTestId('language-option-tr')).toHaveTextContent('Türkçe')
  })

  it('marks the current language as the selected option', () => {
    render(<LanguageSwitcher />)
    open()
    expect(screen.getByTestId('language-option-en')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('language-option-de')).toHaveAttribute('aria-selected', 'false')
  })

  it('switches when an option is clicked', () => {
    render(<LanguageSwitcher />)
    open()
    fireEvent.click(screen.getByTestId('language-option-fr'))
    expect(setLocale).toHaveBeenCalledWith('fr')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('opens and walks the list with the arrow keys alone', () => {
    render(<LanguageSwitcher />)
    const trigger = screen.getByTestId('language-switcher')
    trigger.focus()

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const list = screen.getByRole('listbox')
    // `aria-activedescendant` is how a screen reader follows a roving cursor
    // — on the trigger, because that is where the DOM focus stays. On the
    // list (where it was until 12 Dec 2026) nothing announced the option.
    expect(trigger).toHaveAttribute('role', 'combobox')
    expect(trigger).toHaveAttribute('aria-controls', list.id)
    expect(trigger).toHaveAttribute('aria-activedescendant', expect.stringContaining('-en'))
    expect(list).not.toHaveAttribute('aria-activedescendant')

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(trigger).toHaveAttribute('aria-activedescendant', expect.stringContaining('-de'))
    expect(document.getElementById(trigger.getAttribute('aria-activedescendant')!)).toHaveAttribute('role', 'option')
  })

  it('does not change the language while merely arrowing past a option', () => {
    // The bug this prevents: a keyboard user who scrolls the list would
    // otherwise reload the page's messages on every keypress.
    render(<LanguageSwitcher />)
    const trigger = screen.getByTestId('language-switcher')
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(setLocale).not.toHaveBeenCalled()
  })

  it('commits the highlighted language on Enter', () => {
    render(<LanguageSwitcher />)
    const trigger = screen.getByTestId('language-switcher')
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(setLocale).toHaveBeenCalledWith('de')
  })

  it('jumps to the ends with Home and End', () => {
    render(<LanguageSwitcher />)
    const trigger = screen.getByTestId('language-switcher')
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'End' })
    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(setLocale).toHaveBeenCalledWith(LOCALES[LOCALES.length - 1])
  })

  it('wraps around rather than dead-ending at the last card', () => {
    render(<LanguageSwitcher />)
    const trigger = screen.getByTestId('language-switcher')
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'ArrowUp' })
    fireEvent.keyDown(trigger, { key: 'Enter' })
    expect(setLocale).toHaveBeenCalledWith(LOCALES[LOCALES.length - 1])
  })

  it('closes on Escape and gives focus back, so the tab order is not lost', () => {
    render(<LanguageSwitcher />)
    const trigger = screen.getByTestId('language-switcher')
    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    fireEvent.keyDown(trigger, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    expect(setLocale).not.toHaveBeenCalled()
  })

  it('closes when the pointer goes down elsewhere on the page', () => {
    render(
      <div>
        <LanguageSwitcher />
        <button type="button">somewhere else</button>
      </div>,
    )
    open()
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    fireEvent.pointerDown(screen.getByText('somewhere else'))
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('follows the app when the language changes from somewhere else', async () => {
    render(<LanguageSwitcher />)
    await i18next.changeLanguage('de')
    expect(screen.getByTestId('language-switcher')).toHaveAccessibleName(/Deutsch/)
  })
})

/**
 * Where the language is part of the address, choosing one is going there.
 */
describe('LanguageSwitcher and the address', () => {
  /** Stand on `url`, pick `locale`, and report where the browser was sent. */
  async function chooseAt(url: string, locale: string): Promise<string | null> {
    window.history.replaceState(null, '', url)
    render(<LanguageSwitcher />)
    open()
    fireEvent.click(screen.getByTestId(`language-option-${locale}`))
    expect(setLocale).toHaveBeenCalledWith(locale)
    await waitFor(() => expect(setLocale.mock.results[0]?.type).toBe('return'))
    await Promise.resolve()
    return hardNavigate.mock.calls[0]?.[0] ?? null
  }

  it('goes to the same public page in the chosen language', async () => {
    expect(await chooseAt('/learn', 'de')).toBe('/de/learn')
  })

  it('takes the query and the fragment along', async () => {
    // Until 22 Dec 2026 both were dropped: `/?ref=qr#pricing` became `/de`,
    // and the QR discount and the place on the page went with them.
    expect(await chooseAt('/?ref=qr#pricing', 'de')).toBe('/de?ref=qr#pricing')
    cleanup()
    hardNavigate.mockClear(); setLocale.mockClear()
    expect(await chooseAt('/de/learn?x=1#top', 'en')).toBe('/learn?x=1#top')
  })

  it('only switches inside the app, where the address names no language', async () => {
    expect(await chooseAt('/app', 'fr')).toBeNull()
    cleanup()
    hardNavigate.mockClear(); setLocale.mockClear()
    expect(await chooseAt('/account', 'fr')).toBeNull()
  })

  it('swaps the prefix an app page was entered with, or a reload brings the old language back', async () => {
    // `/de/app` is where "Start free" on the German landing leads. The
    // prefix decides the language of a page load, so French chosen there
    // was German again after a refresh.
    expect(await chooseAt('/de/app', 'fr')).toBe('/fr/app')
    cleanup()
    hardNavigate.mockClear(); setLocale.mockClear()
    expect(await chooseAt('/de/account?tab=plan#billing', 'en')).toBe('/account?tab=plan#billing')
    cleanup()
    hardNavigate.mockClear(); setLocale.mockClear()
    expect(await chooseAt('/de/app/analytics/', 'it')).toBe('/it/app/analytics')
  })

  it('does not reload for the language the address already names', async () => {
    expect(await chooseAt('/de/app', 'de')).toBeNull()
  })

  it('never reloads a screen where a round may be running', async () => {
    // A reload ends the drill at the card it is on. The language still
    // switches; the address waits.
    for (const mode of ['speedDrill', 'deviationTraining', 'betSpread', 'deckEstimation', 'casinoSession'] as const) {
      expect(await chooseAt(`/de/app/${MODE_SLUGS[mode]}`, 'fr')).toBeNull()
      cleanup()
      hardNavigate.mockClear(); setLocale.mockClear()
    }
    // And the screens without one do reload — each by its real slug, so a
    // renamed slug cannot leave the list in the component behind unnoticed.
    for (const mode of ['plan', 'analytics', 'achievements', 'learn', 'strategyChart', 'bankrollSim', 'casinoSessionTracker'] as const) {
      expect(await chooseAt(`/de/app/${MODE_SLUGS[mode]}`, 'fr')).toBe(`/fr/app/${MODE_SLUGS[mode]}`)
      cleanup()
      hardNavigate.mockClear(); setLocale.mockClear()
    }
  })
})
