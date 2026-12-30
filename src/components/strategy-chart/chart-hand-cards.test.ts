import { describe, expect, it } from 'vitest'
import { chartHandCards } from './chart-hand-cards'

const value = (r: string) => (r === 'A' ? 11 : Number(r))

describe('chartHandCards', () => {
  it('adds up to the row for every hard total, without an ace or a pair', () => {
    for (const total of ['17', '16', '15', '14', '13', '12', '11', '10', '9']) {
      const [a, b] = chartHandCards(total)
      expect(value(a.rank) + value(b.rank), total).toBe(Number(total))
      expect(a.rank).not.toBe(b.rank)
      expect([a.rank, b.rank]).not.toContain('A')
    }
    const [a, b] = chartHandCards('5-8')
    expect(value(a.rank) + value(b.rank)).toBe(8)
    expect(a.rank).not.toBe(b.rank)
  })

  it('takes soft hands and pairs at their word', () => {
    expect(chartHandCards('A,7').map(c => c.rank)).toEqual(['A', '7'])
    expect(chartHandCards('10,10').map(c => c.rank)).toEqual(['10', '10'])
  })
})
