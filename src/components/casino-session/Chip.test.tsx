import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Chip, ChipStack } from './Chip'
import { chipBreakdown, chipColor, signBandFill } from './helpers'

describe('chipColor', () => {
  it('follows the table convention: white 1, red 5, blue 10, green 25, black 100, purple 500, gold 1000', () => {
    expect([1, 5, 10, 25, 100, 500, 1000].map(v => chipColor(v).fill))
      .toEqual(['#e8eaed', '#c41e3a', '#1e3a8a', '#15803d', '#1c1917', '#6d28d9', '#d4a847'])
  })

  it('an in-between value takes the colour of the denomination below it', () => {
    expect(chipColor(30).fill).toBe(chipColor(25).fill)
    expect(chipColor(150).fill).toBe(chipColor(100).fill)
  })

  it('every value the rack can offer has a colour of its own', () => {
    const rack = [1, 5, 10, 15, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000]
    expect(new Set(rack.map(v => chipColor(v).fill)).size).toBe(rack.length)
  })
})

describe('chipBreakdown', () => {
  it('cuts a bet into chips, largest first', () => {
    expect(chipBreakdown(175)).toEqual([100, 25, 25, 25])
    expect(chipBreakdown(25)).toEqual([25])
    expect(chipBreakdown(1630)).toEqual([1000, 500, 100, 25, 5])
  })

  it('no bet is no chips, and cents are not chips', () => {
    expect(chipBreakdown(0)).toEqual([])
    expect(chipBreakdown(-20)).toEqual([])
    expect(chipBreakdown(37.5)).toEqual([25, 5, 5, 1, 1])
  })
})

describe('Chip', () => {
  it('prints its label in the ink of its colour', () => {
    const { container } = render(<Chip value={100} label="$100" />)
    const text = container.querySelector('text')
    expect(text?.textContent).toBe('$100')
    expect(text?.getAttribute('fill')).toBe('#ffffff')
  })
})

describe('ChipStack', () => {
  it('shows an empty betting spot when nothing is bet', () => {
    render(<ChipStack amount={0} />)
    expect(screen.getByTestId('bet-spot')).toBeInTheDocument()
  })

  it('stacks one chip per denomination piece and prints the total on the top one', () => {
    const { container } = render(<ChipStack amount={175} />)
    expect(container.querySelectorAll('svg')).toHaveLength(4)
    expect([...container.querySelectorAll('text')].map(t => t.textContent)).toEqual(['$175'])
  })

  it('never draws more than six chips', () => {
    const { container } = render(<ChipStack amount={24} />)   // 5,5,5,5,1,1,1,1
    expect(container.querySelectorAll('svg')).toHaveLength(6)
  })

  it('a won bet is paid with a second stack; a push is not', () => {
    const { rerender } = render(<ChipStack amount={50} outcome="win" />)
    expect(screen.getByTestId('payout-stack')).toBeInTheDocument()
    rerender(<ChipStack amount={50} outcome="blackjack" />)
    expect(screen.getByTestId('payout-stack')).toBeInTheDocument()
    rerender(<ChipStack amount={50} outcome="push" />)
    expect(screen.queryByTestId('payout-stack')).not.toBeInTheDocument()
  })

  it('the payout says what it is worth on its top chip', () => {
    render(<ChipStack amount={25} outcome="blackjack" payout={37.5} />)
    const texts = [...screen.getByTestId('payout-stack').querySelectorAll('text')].map(t => t.textContent)
    expect(texts).toEqual(['$37.50'])
  })

  it('a lost bet is marked as taken', () => {
    render(<ChipStack amount={50} outcome="loss" />)
    expect(screen.getByTestId('bet-stack')).toHaveAttribute('data-outcome', 'loss')
    expect(screen.queryByTestId('payout-stack')).not.toBeInTheDocument()
  })

  it('a surrendered bet is cut in two: half stays in the circle, half is taken', () => {
    const { container } = render(<ChipStack amount={50} outcome="half" />)
    expect(screen.getByTestId('bet-stack')).toHaveAttribute('data-outcome', 'half')
    expect(screen.getByTestId('surrender-stack')).toBeInTheDocument()
    // Both halves are $25, and only the one that stays says so twice over: one label each.
    expect([...container.querySelectorAll('text')].map(t => t.textContent)).toEqual(['$25', '$25'])
    expect(screen.queryByTestId('payout-stack')).not.toBeInTheDocument()
  })

  it('half of an odd bet is shown to the cent', () => {
    const { container } = render(<ChipStack amount={25} outcome="half" />)
    expect(container.querySelector('text')?.textContent).toBe('$12.50')
  })
})

describe('signBandFill', () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map(at => {
      const v = parseInt(hex.slice(at, at + 2), 16) / 255
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }

  it.each([1, 5, 10, 15, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000])('is readable small print on the %i sign', value => {
    const color = chipColor(value)
    const [light, dark] = [luminance(signBandFill(color)), luminance(color.ink)].sort((a, b) => b - a)
    expect((light! + 0.05) / (dark! + 0.05)).toBeGreaterThanOrEqual(4.5)
  })
})
