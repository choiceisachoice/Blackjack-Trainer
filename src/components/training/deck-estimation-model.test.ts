import { describe, it, expect } from 'vitest'
import {
  DECK_TOLERANCE, deckOptions, formatDecks, generateRemainingCards, isAcceptable,
  levelY, separateLabels, shownDecks, signedError, tcSkew, trayGeometry, trayShift, verdictFigures,
} from './deck-estimation-model'

describe('the verdict’s figures', () => {
  it('calls the nearest value on offer the best answer, and its neighbour not', () => {
    // 1.482 decks left: 1.5 is the nearest chip, 1 and 2 are let through by the tolerance.
    expect(verdictFigures(1.5, 1.482, 0.5).nearest).toBe(true)
    expect(verdictFigures(1, 1.482, 0.5).nearest).toBe(false)
    expect(verdictFigures(2, 1.482, 0.5).nearest).toBe(false)
    // Whole decks: 3 is nearest to 3.31, 4 is not (and is not right either).
    expect(verdictFigures(3, 3.31, 1).nearest).toBe(true)
    expect(verdictFigures(4, 3.31, 1).nearest).toBe(false)
    // Below the lowest answer the lowest answer is the nearest.
    expect(verdictFigures(0.5, 0.1, 0.5).nearest).toBe(true)
    expect(verdictFigures(1, 0.3, 1).nearest).toBe(true)
  })

  it('never prints an error of 0.0 with a penalty: a printed match is exact', () => {
    const f = verdictFigures(1.5, 1.482, 0.5)
    expect(f.shownActual).toBe(1.5)
    expect(f.shownError).toBe(0)
    expect(f.skew).toEqual({ kind: 'exact', fraction: 0 })
  })

  it('takes the error from the decks as printed: 5.3 left, said 6, off by 0.7', () => {
    const f = verdictFigures(6, 5.25, 0.5)
    expect(f.shownActual).toBe(5.3)
    expect(f.shownError).toBe(0.7)
    expect(f.skew?.kind).toBe('low')
    expect(f.skew?.fraction).toBeCloseTo(1 - 5.3 / 6, 6)
  })

  it('has no error and no skew when the clock ran out', () => {
    expect(verdictFigures(null, 3.31, 0.5)).toEqual({ shownActual: 3.3, shownError: null, nearest: false, skew: null })
  })

  it('rounds a measured count to the one decimal the screen prints', () => {
    expect(shownDecks(3.3077)).toBe(3.3)
    expect(shownDecks(5.25)).toBe(5.3)
  })
})

describe('centring the tray', () => {
  it('moves the block left by half of what the label gutter is wider than the ruler', () => {
    const { width, labelW } = trayGeometry(960, 600)
    expect(trayShift(960, width, labelW)).toBe(30)
  })

  it('moves only as far as the zone has room on the left', () => {
    const { width, labelW } = trayGeometry(340, 600)
    const total = labelW + 10 + width + 10 + 40
    expect(trayShift(340, width, labelW)).toBe(Math.round(Math.min(17, (340 - total) / 2)))
    expect(trayShift(198, 64, 74)).toBe(0)
  })
})

describe('the answer options', () => {
  it('runs in half decks from 0.5 to the shoe', () => {
    expect(deckOptions(6, 'half')).toEqual([0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6])
    expect(deckOptions(8, 'half')).toHaveLength(16)
  })

  it('runs in whole decks from 1', () => {
    expect(deckOptions(6, 'whole')).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('scoring', () => {
  it('accepts an answer within half a deck, the tolerance the drill scores with', () => {
    expect(DECK_TOLERANCE).toBe(0.5)
    expect(isAcceptable(3.5, 3.31)).toBe(true)
    expect(isAcceptable(3, 3.5)).toBe(true)
    expect(isAcceptable(4, 3.31)).toBe(false)
  })

  it('signs the error: below zero is fewer decks guessed than remain', () => {
    expect(signedError(2.5, 3.6)).toBeCloseTo(-1.1)
    expect(signedError(4, 3)).toBe(1)
  })
})

describe('what an estimate does to a true count', () => {
  it('reads too high when fewer decks are guessed than remain', () => {
    const s = tcSkew(3, 6)
    expect(s.kind).toBe('high')
    expect(s.fraction).toBeCloseTo(1)
  })

  it('reads too low when more decks are guessed than remain', () => {
    const s = tcSkew(4, 3)
    expect(s.kind).toBe('low')
    expect(s.fraction).toBeCloseTo(0.25)
  })

  it('is the same factor at any running count: RC 6 over 2.5 vs over 3', () => {
    const s = tcSkew(2.5, 3)
    expect(6 / 2.5).toBeCloseTo((6 / 3) * (1 + s.fraction))
  })

  it('calls an almost exact estimate exact', () => {
    expect(tcSkew(3, 3.01)).toEqual({ kind: 'exact', fraction: 0 })
  })
})

describe('the tray geometry', () => {
  it('puts none left at the top and the whole shoe at the bottom', () => {
    expect(levelY(0, 6, 300)).toBe(0)
    expect(levelY(6, 6, 300)).toBe(300)
    expect(levelY(3, 6, 300)).toBe(150)
  })

  it('clamps outside the tray', () => {
    expect(levelY(-1, 6, 300)).toBe(0)
    expect(levelY(9, 6, 300)).toBe(300)
  })

  it('keeps labels where they are when they do not touch', () => {
    expect(separateLabels(40, 120, 24, 300)).toEqual([40, 120])
  })

  it('pushes touching labels apart around their middle, in their order', () => {
    const [a, b] = separateLabels(100, 110, 24, 300)
    expect(b - a).toBe(24)
    expect((a + b) / 2).toBe(105)
    const [c, d] = separateLabels(110, 100, 24, 300)
    expect(c - d).toBe(24)
  })

  it('keeps pushed labels inside the tray', () => {
    const [a, b] = separateLabels(2, 6, 24, 300)
    expect(a).toBeGreaterThanOrEqual(12)
    expect(b - a).toBe(24)
  })
})

describe('the questions', () => {
  it('lands most rounds between 30 and 80 % of the shoe left', () => {
    const seq = [0.5, 0.5]
    let i = 0
    expect(generateRemainingCards(312, () => seq[i++ % 2])).toBe(172)
  })

  it('never leaves an empty shoe', () => {
    expect(generateRemainingCards(52, () => 0.99)).toBeGreaterThanOrEqual(1)
  })
})

describe('formatting', () => {
  it('writes decks the way the language does', () => {
    expect(formatDecks(1.5, 'en')).toBe('1.5')
    expect(formatDecks(1.5, 'de')).toBe('1,5')
    expect(formatDecks(2, 'en', true)).toBe('2.0')
  })
})
