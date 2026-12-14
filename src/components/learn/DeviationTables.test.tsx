import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DeviationTables } from './DeviationTables'

describe('DeviationTables', () => {
  it('prints both lists with every row', () => {
    render(<DeviationTables />)
    expect(screen.getByTestId('table-i18').querySelectorAll('tbody tr')).toHaveLength(18)
    expect(screen.getByTestId('table-fab4').querySelectorAll('tbody tr')).toHaveLength(4)
  })

  it('translates the plays and signs the indices', () => {
    render(<DeviationTables />)
    const i18 = screen.getByTestId('table-i18')
    // Insurance leads: any hand, dealer ace, from +3.
    const first = i18.querySelector('tbody tr')!
    expect(first).toHaveTextContent('Any hand')
    expect(first).toHaveTextContent('+3')
    expect(first).toHaveTextContent('Take insurance')
    // Below +3 you decline the side bet. The engine's fallback action for the
    // entry is Hit, and the table used to print it: "Any hand … below that: Hit".
    expect(first.querySelector('td:last-child')).toHaveTextContent('No insurance')
    expect(first).not.toHaveTextContent('Hit')
    // 16 vs 10 at 0 — the classic — reads Stand / Hit in the chart's own words.
    expect(i18).toHaveTextContent(/16\s*10\s*0\s*Stand\s*\(below: Hit\)\s*Hit/)
  })

  it('carries the play below the index inside the play cell for phones, where the fifth column is hidden', () => {
    render(<DeviationTables />)
    const rows = screen.getByTestId('table-i18').querySelectorAll('tbody tr')
    expect(rows[0].querySelector('[data-testid="below-inline"]')).toHaveTextContent('(below: No insurance)')
    expect(rows[1].querySelector('[data-testid="below-inline"]')).toHaveTextContent('(below: Hit)')
    expect(rows[1].querySelector('td:last-child')!.className).toContain('max-sm:hidden')
  })

  it('gives both tables the same column widths', () => {
    render(<DeviationTables />)
    const widths = (id: string) => [...screen.getByTestId(id).querySelectorAll('col')].map(c => c.className)
    expect(widths('table-i18')).toHaveLength(5)
    expect(widths('table-fab4')).toEqual(widths('table-i18'))
  })

  it('lists the four hands whose index changes at an H17 table, H17 number first', () => {
    render(<DeviationTables />)
    const rows = [...screen.getByTestId('table-h17').querySelectorAll('tbody tr')].map(r => [...r.querySelectorAll('td')].map(c => c.textContent))
    expect(rows).toEqual([
      ['11', 'A', '−1', 'Double(below: Hit)', '+1'],
      ['10', 'A', '+3', 'Double(below: Hit)', '+4'],
      ['12', '6', '−3', 'Stand(below: Hit)', '−1'],
      ['15', 'A', '−1', 'Surrender(below: Hit)', '+1'],
    ])
  })

  it('shows a pair as a pair', () => {
    render(<DeviationTables />)
    expect(screen.getByTestId('table-i18')).toHaveTextContent('10-10')
  })
})
