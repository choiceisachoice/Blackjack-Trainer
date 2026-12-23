import { describe, it, expect } from 'vitest'
import { dealOrigin, dealerRest, seatRest, shoeMouth } from './deal-origin'

const scene = { width: 1120, height: 700 }

describe('deal origin: cards start at the shoe', () => {
  it('puts the mouth at the left end of the shoe, in the top right corner', () => {
    const mouth = shoeMouth(scene.width)
    expect(mouth.x).toBe(1120 - 30 - 217)
    expect(mouth.y).toBe(26 + 45)
  })

  it('moves the mouth with the smaller shoe of the upright table', () => {
    const mouth = shoeMouth(560, 0.55)
    expect(mouth.x).toBeCloseTo(560 - 30 - 217 * 0.55)
    expect(mouth.y).toBeCloseTo(26 + 45 * 0.55)
  })

  it('sends the dealer card along the rail, not in from above the table', () => {
    const from = dealOrigin(shoeMouth(scene.width), dealerRest(scene.width))
    expect(from.x).toBeGreaterThan(250)
    // The old start was 190 above the card: outside the felt.
    expect(Math.abs(from.y)).toBeLessThan(60)
  })

  it('starts every seat at the same point of the scene', () => {
    const mouth = shoeMouth(scene.width)
    const starts = [0, 1, 2, 3, 4, 5].map(index => {
      const rest = seatRest(scene, { index, count: 6, slot: 176, lift: [70, 20, 0, 0, 20, 70][index], row: 'arc' })
      const from = dealOrigin(mouth, rest)
      return { x: rest.x + from.x, y: rest.y + from.y }
    })
    for (const s of starts) {
      expect(s.x).toBeCloseTo(mouth.x)
      expect(s.y).toBeCloseTo(mouth.y)
    }
  })

  it('places the seats left and right of the middle, lifted along the arc', () => {
    const left = seatRest(scene, { index: 0, count: 6, slot: 176, lift: 70, row: 'arc' })
    const mid = seatRest(scene, { index: 3, count: 6, slot: 176, lift: 0, row: 'arc' })
    expect(left.x).toBe(560 - 2.5 * 176)
    expect(mid.x).toBe(560 + 0.5 * 176)
    expect(mid.y - left.y).toBe(70)
  })

  it('gives the offset in the units of a row that is drawn smaller', () => {
    const mouth = shoeMouth(560, 0.55)
    const rest = seatRest({ width: 560, height: 900 }, { index: 0, count: 5, slot: 160, row: 'bots', zoom: 0.62 })
    const from = dealOrigin(mouth, rest, 0.62)
    expect(from.x * 0.62).toBeCloseTo(mouth.x - rest.x)
    expect(from.y * 0.62).toBeCloseTo(mouth.y - rest.y)
  })

  it('puts the bots of an upright table above the player', () => {
    const tall = { width: 560, height: 900 }
    const me = seatRest(tall, { index: 0, count: 1, slot: 260, row: 'player' })
    const bot = seatRest(tall, { index: 0, count: 1, slot: 200, row: 'bots', zoom: 0.85 })
    expect(bot.y).toBeLessThan(me.y)
  })
})

describe('a player row drawn larger', () => {
  const scene = { width: 560, height: 850 }
  const rest = (playerZoom: number) => ({
    player: seatRest(scene, { index: 0, count: 1, slot: 260, row: 'player', zoom: playerZoom }),
    bot: seatRest(scene, { index: 0, count: 2, slot: 200, row: 'bots', zoom: 0.7, playerZoom }),
  })

  it('lands its cards higher, and lifts the bots by the height it grew', () => {
    expect(rest(1.2).player.y).toBeLessThan(rest(1).player.y)
    expect(rest(1).bot.y - rest(1.2).bot.y).toBeCloseTo(288 * 0.2)
  })
})
