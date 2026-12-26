import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { CasinoSessionConfigView } from './CasinoSessionConfig'
import { DEFAULT_CONFIG } from './helpers'

/**
 * The amounts on the setup screen have to be typeable, not only steppable.
 * The field used to clamp on every keystroke: clearing it put the minimum of
 * 100 straight back, and the first digit of "250" did the same, so the number
 * could never be written — only reached with the arrows, in steps of 100.
 *
 * Each keystroke is fired as its own change event and appended to what the
 * field shows *after the previous one*, the way a person types. Firing the
 * finished string in one event would pass against the broken field.
 */
afterEach(cleanup)

const setup = () => {
  const onStart = vi.fn()
  render(<CasinoSessionConfigView initialConfig={DEFAULT_CONFIG} onStart={onStart} />)
  return onStart
}

/** Clears the field, then types `text` one character at a time. */
const typeInto = (input: HTMLInputElement, text: string) => {
  fireEvent.change(input, { target: { value: '' } })
  for (const ch of text) fireEvent.change(input, { target: { value: input.value + ch } })
}

const field = (name: string) => screen.getByRole('spinbutton', { name }) as HTMLInputElement
const bankroll = () => field('Starting bankroll')

describe('CasinoSessionConfigView — amounts', () => {
  it('takes a typed starting bankroll of 250', () => {
    const onStart = setup()
    typeInto(bankroll(), '250')
    expect(bankroll()).toHaveValue(250)
    fireEvent.click(screen.getByTestId('start-session'))
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ startingBankroll: 250 }))
  })

  it('takes typed minimum and maximum bets', () => {
    const onStart = setup()
    typeInto(field('Min bet'), '15')
    typeInto(field('Max bet'), '750')
    fireEvent.click(screen.getByTestId('start-session'))
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ minBet: 15, maxBet: 750 }))
  })

  it('lets the field be empty while typing, and puts the last amount back if left empty', () => {
    setup()
    fireEvent.change(bankroll(), { target: { value: '' } })
    expect(bankroll()).toHaveDisplayValue('')
    fireEvent.blur(bankroll())
    expect(bankroll()).toHaveValue(DEFAULT_CONFIG.startingBankroll)
  })

  it('brings an amount outside the limits back inside them when the field is left', () => {
    const onStart = setup()
    typeInto(bankroll(), '50')
    fireEvent.blur(bankroll())
    expect(bankroll()).toHaveValue(100)
    typeInto(bankroll(), '999999')
    fireEvent.blur(bankroll())
    expect(bankroll()).toHaveValue(100000)
    fireEvent.click(screen.getByTestId('start-session'))
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ startingBankroll: 100000 }))
  })

  it('confirms a typed amount with Enter', () => {
    setup()
    typeInto(bankroll(), '50')
    fireEvent.keyDown(bankroll(), { key: 'Enter' })
    expect(bankroll()).toHaveValue(100)
  })

  it('still steps with the arrows', () => {
    const onStart = setup()
    fireEvent.change(bankroll(), { target: { value: String(DEFAULT_CONFIG.startingBankroll + 100) } })
    expect(bankroll()).toHaveValue(DEFAULT_CONFIG.startingBankroll + 100)
    fireEvent.click(screen.getByTestId('start-session'))
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ startingBankroll: DEFAULT_CONFIG.startingBankroll + 100 }))
  })
})

/**
 * Start used to wait under the whole form — two scrolls down on a 720px
 * desktop. It is now in a bar held at the foot of the screen on every size,
 * with the chosen table in one line beside it, above the cookie bar.
 */
describe('CasinoSessionConfigView — the start bar', () => {
  it('holds Start at the foot of the screen, above the cookie bar, on every size', () => {
    setup()
    const bar = screen.getByTestId('setup-action-bar')
    expect(bar).toContainElement(screen.getByTestId('start-session'))
    expect(bar.className).toMatch(/(^|\s)sticky(\s|$)/)
    expect(bar.className).not.toMatch(/max-sm:sticky/)
    expect(bar.className).toContain('var(--cookie-bar')
  })

  it('says that two decks are graded on the chart for four to eight', () => {
    // The engine has no double-deck chart; a right double-deck play (9 v 2)
    // is marked wrong there, and the setup has to say so.
    setup()
    expect(screen.queryByTestId('two-deck-hint')).not.toBeInTheDocument()
    const decks = screen.getByRole('group', { name: 'Decks' })
    fireEvent.click(within(decks).getByText('2'))
    expect(screen.getByTestId('two-deck-hint')).toHaveTextContent(/graded with the chart and index numbers for 4–8 decks/)
    fireEvent.click(within(decks).getByText('8'))
    expect(screen.queryByTestId('two-deck-hint')).not.toBeInTheDocument()
  })

  it('says in one line which table is about to open', () => {
    setup()
    expect(screen.getByTestId('setup-summary')).toHaveTextContent(
      'Card counting · 20 hands · 6 decks · S17 · 3:2 · 2 other players · $25–$500',
    )
  })

  it('puts the count options back as they were on the way back from Just Blackjack', () => {
    const onStart = setup()
    const countCheck = () => screen.getByRole('group', { name: 'Count check' })
    fireEvent.click(within(countCheck()).getByRole('button', { name: '10' }))

    fireEvent.click(screen.getByRole('button', { name: 'Just Blackjack' }))
    fireEvent.click(screen.getByTestId('start-session'))
    expect(onStart).toHaveBeenLastCalledWith(expect.objectContaining({ playStyle: 'basic', countCheckFrequency: 'never', showDeviationHints: false }))

    fireEvent.click(screen.getByRole('button', { name: 'Card counting' }))
    fireEvent.click(screen.getByTestId('start-session'))
    expect(onStart).toHaveBeenLastCalledWith(expect.objectContaining({
      playStyle: 'counting', countCheckFrequency: 'every10', showDeviationHints: DEFAULT_CONFIG.showDeviationHints,
    }))
  })

  it('a setup that opens on Just Blackjack gets the default count options on Card counting', () => {
    const onStart = vi.fn()
    render(<CasinoSessionConfigView
      initialConfig={{ ...DEFAULT_CONFIG, playStyle: 'basic', countCheckFrequency: 'never', showDeviationHints: false }}
      onStart={onStart} />)
    fireEvent.click(screen.getByRole('button', { name: 'Card counting' }))
    fireEvent.click(screen.getByTestId('start-session'))
    expect(onStart).toHaveBeenLastCalledWith(expect.objectContaining({
      countCheckFrequency: DEFAULT_CONFIG.countCheckFrequency, showDeviationHints: DEFAULT_CONFIG.showDeviationHints,
    }))
  })

  it('follows the choices made above it', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Just Blackjack' }))
    fireEvent.click(screen.getByRole('button', { name: 'Unlimited' }))
    fireEvent.click(screen.getByRole('button', { name: '0' }))
    expect(screen.getByTestId('setup-summary')).toHaveTextContent(/^Just Blackjack · Unlimited · 6 decks · S17 · 3:2 · Alone at the table/)
  })
})
