import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { FeltPrint } from './FeltPrint'

describe('FeltPrint', () => {
  it('lies behind the table and never takes a click', () => {
    render(<FeltPrint />)
    const print = screen.getByTestId('felt-print')
    expect(print.getAttribute('aria-hidden')).not.toBeNull()
    expect(print.className).toContain('pointer-events-none')
    expect(print.style.zIndex).toBe('-1')
  })

  it('carries the weave, the light and the pinstripe', () => {
    render(<FeltPrint />)
    expect(screen.getByTestId('felt-print').children).toHaveLength(3)
  })
})
