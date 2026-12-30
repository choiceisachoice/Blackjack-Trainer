import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useMediaQuery } from './use-media-query'

afterEach(() => vi.unstubAllGlobals())

describe('useMediaQuery', () => {
  it('follows the query', () => {
    let matches = false
    let change = () => {}
    vi.stubGlobal('matchMedia', () => ({
      get matches() { return matches },
      addEventListener: (_: string, f: () => void) => { change = f },
      removeEventListener: () => {},
    }))
    const { result } = renderHook(() => useMediaQuery('(min-width: 1024px)'))
    expect(result.current).toBe(false)
    matches = true
    act(() => change())
    expect(result.current).toBe(true)
  })

  it('is false where the browser has no matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(renderHook(() => useMediaQuery('(min-width: 1px)')).result.current).toBe(false)
  })
})
