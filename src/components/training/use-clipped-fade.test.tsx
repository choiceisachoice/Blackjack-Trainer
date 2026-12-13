import { describe, it, expect, afterEach, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { useClippedFade } from './use-clipped-fade'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

function List({ rows }: { rows: number }) {
  const { ref, clipped, style } = useClippedFade<HTMLUListElement>(rows)
  return <ul ref={ref} data-testid="list" data-clipped={clipped} data-faded={style !== undefined} />
}

describe('useClippedFade', () => {
  it('has no fade over a list that fits, and one as soon as a row is cut off', () => {
    let height = 144
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(144)
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(() => height)
    const { rerender } = render(<List rows={4} />)
    expect(screen.getByTestId('list')).toHaveAttribute('data-clipped', 'false')
    expect(screen.getByTestId('list')).toHaveAttribute('data-faded', 'false')
    height = 180
    rerender(<List rows={5} />)
    expect(screen.getByTestId('list')).toHaveAttribute('data-clipped', 'true')
    expect(screen.getByTestId('list')).toHaveAttribute('data-faded', 'true')
  })
})
