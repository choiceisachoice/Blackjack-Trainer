import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { localeReady } from '../../i18n'
import { ChartDetail, ChartDetailEmpty } from './ChartDetail'

beforeAll(() => localeReady)
afterEach(cleanup)

const base = { hand: '16', handName: 'Hard 16', dealer: '10', action: 'SU' as const, fallback: 'Where surrender is not offered: Hit.' }

describe('ChartDetail', () => {
  it('says the spot, the play, the fallback and both sides of the count', () => {
    const onClose = vi.fn()
    render(<ChartDetail {...base} beside deviation={{ index: 2, threshold: 0, above: 'Stand', below: 'Hit' } as never} onClose={onClose} />)
    expect(screen.getByRole('heading')).toHaveTextContent('Hard 16 vs 10')
    expect(screen.getByTestId('chart-detail-action')).toHaveTextContent('Surrender')
    expect(screen.getByTestId('chart-fallback')).toHaveTextContent('Hit')
    expect(screen.getByTestId('chart-detail-count')).toHaveTextContent('Without late surrender:')
    expect(screen.getByTestId('chart-detail-count')).toHaveTextContent('TC below 0Hit')
    expect(screen.getByTestId('chart-detail-count')).toHaveTextContent('TC 0 or higherStand')
    fireEvent.click(screen.getByTestId('chart-detail-close'))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('is a sheet where there is no room beside the chart, and leaves out what there is not', () => {
    render(<ChartDetail {...base} action="H" fallback="" beside={false} onClose={() => {}} />)
    expect(screen.getByTestId('chart-detail').className).toContain('fixed')
    expect(screen.queryByTestId('chart-fallback')).toBeNull()
    expect(screen.queryByTestId('chart-detail-count')).toBeNull()
  })

  it('asks for a cell while none is chosen', () => {
    render(<ChartDetailEmpty />)
    expect(screen.getByTestId('chart-detail-empty')).toHaveTextContent('Choose a cell')
  })
})
