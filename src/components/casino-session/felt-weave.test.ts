import { describe, it, expect } from 'vitest'
import { FELT_WEAVE } from './felt-weave'

describe('FELT_WEAVE', () => {
  it('is an inline SVG data URI, which the CSP allows as an image', () => {
    expect(FELT_WEAVE.startsWith('url("data:image/svg+xml;utf8,')).toBe(true)
  })

  it('tiles without seams and escapes the filter reference', () => {
    expect(FELT_WEAVE).toContain("stitchTiles='stitch'")
    expect(FELT_WEAVE).toContain('url(%23w)')
    expect(FELT_WEAVE).not.toContain('"<')
  })
})
