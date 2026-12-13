import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveStatus } from './LiveStatus'

describe('LiveStatus', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('is empty when it arrives and speaks a moment later', () => {
    render(<LiveStatus text="Correct! Stand" />)
    const region = screen.getByRole('status')
    expect(region).toBeEmptyDOMElement()
    act(() => { vi.advanceTimersByTime(100) })
    expect(region).toHaveTextContent('Correct! Stand')
  })
})
