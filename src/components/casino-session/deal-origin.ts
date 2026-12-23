import { DEALER_CARD, TABLE_CARD } from './helpers'

/**
 * Where a dealt card starts: at the shoe.
 *
 * The table is a scene of known size with the shoe in its top right corner,
 * the dealer in the middle of the top rail and the seats along the bottom, so
 * where a card lands and where the shoe's mouth is are both arithmetic — no
 * element is measured (measuring inside a scene that is CSS-scaled, with seat
 * rows that are zoomed and split hands that are scaled again, is three
 * divisions that each have to be right).
 *
 * Everything here is in table units, from the scene's top left corner. The
 * figures for the rail and the seat are the ones `CasinoTable` and `SeatView`
 * lay out with; they place a card's start within a card's width of the mouth,
 * which is all a flight of 0.6 s shows.
 */

/** An offset from where a card lands to where its flight starts. */
export interface DealOrigin {
  x: number
  y: number
}

/** A point on the scene. */
export interface ScenePoint {
  x: number
  y: number
}

/** The glide a card makes where no table has said where its shoe is. */
export const DEFAULT_DEAL_ORIGIN: DealOrigin = { x: 170, y: -190 }

/** The felt's border, and its padding at the top and the sides. */
const BORDER = 12
const PAD_TOP = 14
const PAD_SIDE = 18
/** The shoe's housing as `ShoeHousing` draws it. */
const SHOE = { width: 217, height: 90 }
/** A seat from its cards' room down to its name: 134 + 92 + 26 + 36. */
const SEAT_HEIGHT = 288
/** From a seat's top edge to the middle of its cards. */
const SEAT_CARD_CENTRE = 6 + TABLE_CARD.height / 2
/** The felt's padding under the seats: wide table, upright table. */
const PAD_BOTTOM = { arc: 12, stacked: 30 }
/** The gap under the other players' row on an upright table (`mb-2`). */
const BOT_ROW_GAP = 8

/**
 * The shoe's mouth: the left end of its housing, where the cards leave it.
 *
 * @param sceneWidth - The scene's width
 * @param railZoom - How large the shoe is drawn (smaller on an upright table)
 */
export function shoeMouth(sceneWidth: number, railZoom = 1): ScenePoint {
  return {
    x: sceneWidth - BORDER - PAD_SIDE - SHOE.width * railZoom,
    y: BORDER + PAD_TOP + (SHOE.height / 2) * railZoom,
  }
}

/** The middle of the dealer's first two cards. */
export function dealerRest(sceneWidth: number): ScenePoint {
  // The label line and its gap, then half a card.
  return { x: sceneWidth / 2, y: BORDER + PAD_TOP + 28 + DEALER_CARD.height / 2 }
}

/**
 * The middle of a seat's cards.
 *
 * @param scene - The scene's size
 * @param seat - Where the seat is: `index` of `count` seats of width `slot`
 *   in a centred row; `lift` raises it along the arc; `row` is the wide
 *   table's one row, or the upright table's player row or bots' row; `zoom` is
 *   how large the seat's row is drawn, `playerZoom` how large the player's row
 *   under a bots' row is
 */
export function seatRest(
  scene: { width: number; height: number },
  seat: { index: number; count: number; slot: number; lift?: number; row: 'arc' | 'player' | 'bots'; zoom?: number; playerZoom?: number },
): ScenePoint {
  const zoom = seat.row === 'arc' ? 1 : seat.zoom ?? 1
  const x = scene.width / 2 + (seat.index - (seat.count - 1) / 2) * seat.slot * zoom
  const floor = scene.height - BORDER - (seat.row === 'arc' ? PAD_BOTTOM.arc : PAD_BOTTOM.stacked)
  const bottom = seat.row === 'bots' ? floor - SEAT_HEIGHT * (seat.playerZoom ?? 1) - BOT_ROW_GAP : floor
  const y = bottom - (SEAT_HEIGHT - SEAT_CARD_CENTRE) * zoom - (seat.lift ?? 0)
  return { x, y }
}

/**
 * The offset a card starts at so that its flight begins at the shoe.
 *
 * @param mouth - The shoe's mouth
 * @param rest - Where the card lands
 * @param zoom - How large the card's row is drawn: the offset is applied
 *   inside the row, in the row's own units
 */
export function dealOrigin(mouth: ScenePoint, rest: ScenePoint, zoom = 1): DealOrigin {
  const z = zoom > 0 ? zoom : 1
  return { x: (mouth.x - rest.x) / z, y: (mouth.y - rest.y) / z }
}

/** The felt left between the dealer's last card and the shoe. */
const SHOE_CLEARANCE = 8

/**
 * The room a dealer hand has: from its first card's left edge to the shoe.
 *
 * The hand grows to the right from a fixed first card, and on an upright
 * table the shoe stands 194 units from that edge: a fourth card (210) ended
 * under it.
 *
 * @param sceneWidth - The scene's width
 * @param mouth - The shoe's mouth (`shoeMouth`)
 */
export function dealerRoom(sceneWidth: number, mouth: ScenePoint): number {
  const firstLeft = sceneWidth / 2 - (DEALER_CARD.width + DEALER_CARD.step) / 2
  return mouth.x - firstLeft - SHOE_CLEARANCE
}
