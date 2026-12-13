import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ActionButtons, ClockFill, InsurancePrompt } from './ActionButtons'
import { labelZoomFor, withoutKeyHint } from './helpers'

const coarse = (on: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: on && q.includes('coarse'), addEventListener() {}, removeEventListener() {} }))
afterEach(() => { vi.unstubAllGlobals() })

describe('key hints', () => {
  it('are cut from a label', () => {
    expect(withoutKeyHint('Continue (Enter)')).toBe('Continue')
    expect(withoutKeyHint('Continuer (Entrée)')).toBe('Continuer')
    expect(withoutKeyHint('Yes — $12.50 (Y)')).toBe('Yes — $12.50')
    expect(withoutKeyHint('Next hand')).toBe('Next hand')
  })
})

describe('labels on a table drawn small', () => {
  it('are drawn back up below 0.85, and never past 1.3', () => {
    expect(labelZoomFor(1)).toBe(1)
    expect(labelZoomFor(0.85)).toBe(1)
    expect(labelZoomFor(0.67)).toBeCloseTo(0.85 / 0.67)
    expect(labelZoomFor(0.4)).toBe(1.3)
    expect(labelZoomFor(0)).toBe(1)
  })
})

describe('the insurance question', () => {
  it('says what Yes costs', () => {
    coarse(false)
    const onAnswer = vi.fn()
    render(<InsurancePrompt hand={null} onAnswer={onAnswer} stake="$12.50" />)
    expect(screen.getByTestId('insurance-yes')).toHaveTextContent('Yes — $12.50 (Y)')
    fireEvent.click(screen.getByTestId('insurance-yes'))
    expect(onAnswer).toHaveBeenCalledWith(true)
  })

  it('drops the key on a touch screen and keeps the price', () => {
    coarse(true)
    render(<InsurancePrompt hand={1} onAnswer={() => {}} stake="$50" />)
    expect(screen.getByTestId('insurance-yes')).toHaveTextContent(/^Yes — \$50$/)
    expect(screen.getByTestId('insurance-ask')).toHaveTextContent('Insure hand 2?')
  })

  it('is a plain Yes at a table that shows no money', () => {
    coarse(false)
    render(<InsurancePrompt hand={null} onAnswer={() => {}} />)
    expect(screen.getByTestId('insurance-yes')).toHaveTextContent('Yes (Y)')
  })
})

describe('the clocks', () => {
  it('move their bar by transform, never by width', () => {
    const { rerender } = render(<ClockFill secondsLeft={30} secondsTotal={30} />)
    const fill = screen.getByTestId('clock-fill')
    expect(fill.style.transform).toBe('translateX(0.00%)')
    expect(fill.style.width).toBe('')
    expect(fill.className).toContain('transition-transform')
    rerender(<ClockFill secondsLeft={15} secondsTotal={30} />)
    expect(fill.style.transform).toBe('translateX(-50.00%)')
    rerender(<ClockFill secondsLeft={0} secondsTotal={30} />)
    expect(fill.style.transform).toBe('translateX(-100.00%)')
  })

  it('turn red for the last five seconds', () => {
    render(<ClockFill secondsLeft={5} secondsTotal={30} />)
    expect(screen.getByTestId('clock-fill').className).toContain('bg-error')
  })
})

describe('the action buttons', () => {
  it('carry Hit on the chip green and Stand on the chip red, where white type is readable', () => {
    coarse(false)
    render(<ActionButtons onAction={() => {}} canDouble canSplit canSurrender humanBusted={false} />)
    expect(screen.getByTestId('action-hit').className).toContain('bg-chip-green')
    expect(screen.getByTestId('action-stand').className).toContain('bg-chip-red')
  })
})
