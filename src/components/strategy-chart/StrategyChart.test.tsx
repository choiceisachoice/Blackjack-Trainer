import { render, screen, fireEvent, within, act } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { StrategyChart } from './StrategyChart'
import { useAppStore } from '../../store/app-store'
import { DEFAULT_RULES } from '../../engine/rules/types'

/** The S17/H17 controls live in a labelled group (cells can share their text). */
function ruleButton(name: 'S17' | 'H17') {
  return within(screen.getByRole('group', { name: 'Dealer rule' })).getByRole('button', { name })
}

/**
 * One chart cell by its spoken name — by attribute, because a role query
 * walks the accessibility tree of all 280 buttons and takes seconds.
 */
function cellNamed(name: string, exact = false): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>('[data-testid="chart-cell"]')]
    .filter(el => (exact ? el.getAttribute('aria-label') === name : el.getAttribute('aria-label')?.startsWith(name)))
  expect(found, name).toHaveLength(1)
  return found[0]
}

describe('StrategyChart', () => {
  beforeEach(() => {
    useAppStore.setState({ selectedRules: { ...DEFAULT_RULES, dealerHitsSoft17: false } })
  })

  it('renders the chart with the rule controls and deviation toggle', () => {
    render(<StrategyChart />)
    expect(screen.getByText('Strategy Chart')).toBeInTheDocument()
    expect(ruleButton('S17')).toBeInTheDocument()
    expect(ruleButton('H17')).toBeInTheDocument()
    expect(screen.getByText(/Deviations \(Illustrious 18\)/)).toBeInTheDocument()
  })

  it('shows the deviation legend by default and hides it when toggled off', () => {
    render(<StrategyChart />)
    expect(screen.getByText('Count Deviation')).toBeInTheDocument()
    fireEvent.click(screen.getByText(/Deviations \(Illustrious 18\)/))
    expect(screen.queryByText('Count Deviation')).not.toBeInTheDocument()
  })

  it('opens the detail panel when a cell is clicked', () => {
    render(<StrategyChart />)
    // By test id, not by a styling class. This used to look for `text-white`,
    // which broke the moment the cell ink changed — the same coupling that
    // once hung a test id on a translated label.
    const cell = screen.getAllByTestId('chart-cell')[0]
    expect(cell).toBeTruthy()
    fireEvent.click(cell)
    expect(screen.getByTestId('chart-detail')).toHaveTextContent('Hard 17 vs 2')
  })

  it('fits a phone: no fixed width below sm, all ten dealer columns in one grid', () => {
    render(<StrategyChart />)
    const content = screen.getByTestId('chart-scroll').firstElementChild as HTMLElement
    // The 616px floor applies from `sm` up only; on a phone the chart shrinks to fit.
    expect(content.style.minWidth).toBe('')
    expect(content.className).toContain('sm:min-w-[616px]')
    const firstRow = screen.getAllByTestId('chart-hand')[0].parentElement as HTMLElement
    expect(firstRow.className).toContain('grid-cols-[40px_repeat(10,minmax(0,1fr))]')
    expect(firstRow.querySelectorAll('[data-testid="chart-cell"]')).toHaveLength(10)
  })

  it('switches the strategy table when H17 is selected', () => {
    render(<StrategyChart />)
    expect(screen.getByText(/6 decks/).textContent).toMatch(/S17/)
    fireEvent.click(ruleButton('H17'))
    expect(screen.getByText(/6 decks/).textContent).toMatch(/H17/)
  })

  it('says "select a cell" once: the rules line names the table and nothing else', () => {
    render(<StrategyChart />)
    expect(screen.getAllByText(/select any cell/i)).toHaveLength(1)
    expect(screen.getByText(/6 decks/).textContent).toBe('S17 · 6 decks · double after split (DAS) · late surrender · blackjack pays 3:2')
  })

  it('takes the dealer rule from the page when the page holds it', () => {
    const seen: boolean[] = []
    const { rerender } = render(<StrategyChart h17={false} onH17Change={v => seen.push(v)} />)
    fireEvent.click(ruleButton('H17'))
    expect(seen).toEqual([true])
    // Controlled: the table follows the prop, not the click.
    expect(cellNamed('Hard 11 vs A: Hit')).toBeInTheDocument()
    rerender(<StrategyChart h17 onH17Change={v => seen.push(v)} />)
    expect(cellNamed('Hard 11 vs A: Double')).toBeInTheDocument()
  })

  it('says what to do where the double or the surrender is not on offer', () => {
    // The table grades these; the chart showed only "Double" and "Surrender".
    render(<StrategyChart />)
    const fallback = () => screen.getByTestId('chart-fallback')
    fireEvent.click(cellNamed('Soft A,7 vs 4: Double'))
    expect(fallback()).toHaveTextContent('Where you cannot double: Stand.')
    fireEvent.click(cellNamed('Hard 11 vs 6: Double'))
    expect(fallback()).toHaveTextContent('Where you cannot double: Hit.')
    fireEvent.click(cellNamed('Hard 16 vs 10: Surrender'))
    expect(fallback()).toHaveTextContent('Where surrender is not offered: Hit.')
    // A plain hit or stand has nothing to fall back on.
    fireEvent.click(cellNamed('Hard 17 vs 10: Stand'))
    expect(screen.queryByTestId('chart-fallback')).not.toBeInTheDocument()
    // H17: 8,8 against an ace surrenders, and splits where it cannot.
    fireEvent.click(ruleButton('H17'))
    fireEvent.click(cellNamed('Pair 8,8 vs A: Surrender'))
    expect(fallback()).toHaveTextContent('Where surrender is not offered: Split.')
  })

  it('shows the H17 index on 11 vs A under H17, where the cell already doubles', () => {
    render(<StrategyChart />)
    // S17: a hit with the index on it.
    fireEvent.click(cellNamed('Hard 11 vs A: Hit · Count Deviation 9', true))
    expect(screen.getByTestId('chart-detail')).toHaveTextContent('TC +1 or higherDouble')
    fireEvent.click(ruleButton('H17'))
    // H17: the open panel follows the table, with that table's own index.
    expect(cellNamed('Hard 11 vs A: Double · Count Deviation 9', true)).toBeInTheDocument()
    expect(screen.getByTestId('chart-detail-action')).toHaveTextContent('Double')
    expect(screen.getByTestId('chart-detail')).toHaveTextContent('TC −1 or higherDouble')
    // The other indices stay.
    expect(cellNamed('Hard 12 vs 3: Hit · Count Deviation 7', true)).toBeInTheDocument()
  })

  it('is one Tab stop per table, and the arrow keys move inside and between tables', () => {
    render(<StrategyChart />)
    const cells = screen.getAllByTestId('chart-cell')
    expect(cells.filter(c => c.tabIndex === 0)).toHaveLength(4)
    const first = cellNamed('Hard 17 vs 2: Stand', true)
    expect(first.tabIndex).toBe(0)
    act(() => first.focus())
    fireEvent.keyDown(first, { key: 'ArrowRight' })
    const next = cellNamed('Hard 17 vs 3: Stand', true)
    expect(document.activeElement).toBe(next)
    // The table's Tab stop follows the keyboard.
    expect(next.tabIndex).toBe(0)
    expect(first.tabIndex).toBe(-1)
    fireEvent.keyDown(next, { key: 'End' })
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Hard 17 vs A: Stand')
    fireEvent.keyDown(document.activeElement!, { key: 'Home' })
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Hard 16 vs 2: Stand/)
    // Past the last row of a table: on into the next one.
    const lastRow = cellNamed('Hard 12 vs 2: Hit')
    act(() => lastRow.focus())
    fireEvent.keyDown(lastRow, { key: 'ArrowDown' })
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Hard 11 vs 2: Double/)
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(lastRow)
  })

  it('never hides the focus ring: only the selected cell sets an outline', () => {
    render(<StrategyChart />)
    const cell = screen.getAllByTestId('chart-cell')[0]
    expect(cell.style.outline).toBe('')
    expect(cell.className).toContain('focus-visible:outline-white!')
    fireEvent.click(cell)
    expect(cell.style.outline).toContain('2px solid')
  })

  it('announces the opened cell and closes the panel on Escape, back on the cell', () => {
    render(<StrategyChart />)
    const status = screen.getByTestId('chart-announce')
    expect(status).toBeEmptyDOMElement()
    const cell = cellNamed('Hard 16 vs 10: Surrender')
    act(() => cell.focus())
    fireEvent.click(cell)
    expect(status).toHaveTextContent('Hard 16 vs 10: Surrender. Give up the hand and get half your bet back. Where surrender is not offered: Hit. Count Deviation: Without late surrender: At True Count 0 or higher → Stand (below: Hit)')
    fireEvent.keyDown(cell, { key: 'Escape' })
    expect(screen.queryByTestId('chart-detail')).not.toBeInTheDocument()
    expect(status).toBeEmptyDOMElement()
    // From the panel's own button the keyboard returns to the cell.
    fireEvent.click(cell)
    const dismissButton = screen.getByTestId('chart-detail-close')
    act(() => dismissButton.focus())
    fireEvent.click(dismissButton)
    expect(document.activeElement).toBe(cell)
  })

  it('never scrolls the page to the explanation: a sheet, or a column beside the chart', () => {
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled
    const matches = (yes: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: yes, addEventListener() {}, removeEventListener() {} }))
    matches(false)
    const phone = render(<StrategyChart />)
    expect(screen.queryByTestId('chart-detail-empty')).toBeNull()
    fireEvent.click(screen.getAllByTestId('chart-cell')[0])
    expect(screen.getByTestId('chart-detail').className).toContain('fixed')
    phone.unmount()

    // The column is there before a cell is chosen, so choosing moves nothing.
    matches(true)
    render(<StrategyChart />)
    expect(screen.getByTestId('chart-detail-empty')).toBeInTheDocument()
    fireEvent.click(screen.getAllByTestId('chart-cell')[0])
    expect(screen.queryByTestId('chart-detail-empty')).toBeNull()
    expect(screen.getByTestId('chart-detail').className).not.toContain('fixed')
    expect(scrolled).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('explains the cell in the place the page offers, and tells the page', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    const slot = document.body.appendChild(document.createElement('div'))
    const onDetail = vi.fn()
    render(<StrategyChart detailSlot={slot} onDetail={onDetail} />)
    expect(screen.queryByTestId('chart-detail-empty')).toBeNull()
    fireEvent.click(screen.getAllByTestId('chart-cell')[0])
    expect(slot.querySelector('[data-testid="chart-detail"]')).not.toBeNull()
    expect(onDetail).toHaveBeenLastCalledWith(true)
    fireEvent.click(screen.getByTestId('chart-detail-close'))
    expect(slot).toBeEmptyDOMElement()
    expect(onDetail).toHaveBeenLastCalledWith(false)
    slot.remove()
    vi.unstubAllGlobals()
  })

  it('is a real table per section: caption, dealer columns, hand rows, named cells', () => {
    render(<StrategyChart />)
    const tables = screen.getAllByRole('table')
    expect(tables).toHaveLength(4)
    expect(tables.every(el => el.tagName === 'TABLE')).toBe(true)
    // The caption names the table; the h3 inside it keeps the heading outline.
    expect(tables[0].querySelector('caption')?.textContent).toMatch(/Hard Totals \(12-17\+\)/)
    expect(within(tables[0]).getByRole('heading', { level: 3 })).toBeInTheDocument()
    // One hand column + ten dealer columns, all column headers.
    const headers = within(tables[0]).getAllByRole('columnheader')
    expect(headers).toHaveLength(11)
    expect(headers[10]).toHaveAccessibleName('Dealer A')
    expect(within(tables[0]).getAllByRole('rowheader').map(h => h.textContent)).toEqual(['17', '16', '15', '14', '13', '12'])
    // Each cell is said the way a player would say it.
    expect(cellNamed('Hard 16 vs 10: Surrender')).toBeInTheDocument()
    expect(cellNamed('Soft A,7 vs 6: Double', true)).toBeInTheDocument()
    expect(cellNamed('Pair 8,8 vs A: Split', true)).toBeInTheDocument()
  })

  it('takes a page title and extra controls, and keeps its own title without them', () => {
    // Plain selectors rather than role queries: the chart is a few hundred
    // cells, drawn twice here, and a role query walks all of it each time —
    // past the time limit when the whole suite is running beside it.
    const first = render(<StrategyChart heading="h1" title="Blackjack Strategy Chart" subtitle="Sub line" actions={<button>Print chart</button>} />)
    const h1s = first.container.querySelectorAll('h1')
    expect(h1s).toHaveLength(1)
    expect(h1s[0]).toHaveTextContent('Blackjack Strategy Chart')
    expect(screen.getByText('Sub line')).toBeInTheDocument()
    expect(screen.getByText('Print chart').tagName).toBe('BUTTON')
    first.unmount()
    const second = render(<StrategyChart />)
    expect(second.container.querySelector('h1')).toBeNull()
    expect(second.container.querySelector('h2')).toHaveTextContent('Strategy Chart')
  })

  it('puts the section titles one level below an h1 title, so the outline does not skip', () => {
    render(<StrategyChart heading="h1" />)
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(4)
    expect(screen.getAllByRole('table').every(t => t.querySelector('caption h2'))).toBe(true)
  })
})
