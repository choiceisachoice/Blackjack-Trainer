import { useId } from 'react'

interface TableLegendProps {
  /** Blackjack payout multiplier (1.5 = 3:2, 1.2 = 6:5). */
  blackjackPays: number
  /** Whether the dealer hits soft 17 (H17) or stands (S17). */
  dealerHitsSoft17: boolean
}

/** The product's spade, as in the favicon (32-unit box). */
const SPADE_PATH = 'M16 5c0 0-9.5 7.4-9.5 13.1a4.8 4.8 0 0 0 8.1 3.4c-.4 2.4-1.4 4.3-3.2 6.1h9.2c-1.8-1.8-2.8-3.7-3.2-6.1a4.8 4.8 0 0 0 8.1-3.4C25.5 12.4 16 5 16 5z'

/** Curved box around the two lower lines (Variant B). */
const BOX_PATH = 'M 165 120 Q 400 192 635 120 Q 653 165 622 172 Q 400 246 178 172 Q 147 165 165 120 Z'

/**
 * The curved gold table legend printed on the felt, following the table's rim.
 *
 * Layout (Variant B): "BLACKJACK PAYS …" sits above, outside a curved box that
 * frames the dealer rule + insurance line. All wording is derived from the
 * active session rules, exactly like a real casino layout.
 */
export function TableLegend({ blackjackPays, dealerHitsSoft17 }: TableLegendProps) {
  const payLine = `BLACKJACK PAYS ${blackjackPays >= 1.5 ? '3 TO 2' : '6 TO 5'}`
  const dealerLine = `DEALER MUST ${dealerHitsSoft17 ? 'HIT' : 'STAND ON'} SOFT 17`
  // The landing draws more than one table, and an id must be unique in the
  // page: with two `tl-top`s every textPath follows the first one.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const top = `tl-top-${uid}`, mid = `tl-mid-${uid}`, bot = `tl-bot-${uid}`

  return (
    <svg
      viewBox="0 74 800 144"
      className="w-full h-auto overflow-visible"
      aria-hidden="true"
      data-testid="table-legend"
    >
      <defs>
        <path id={top} d="M 180 96 Q 400 170 620 96" fill="none" />
        <path id={mid} d="M 205 140 Q 400 210 595 140" fill="none" />
        <path id={bot} d="M 200 162 Q 400 230 600 162" fill="none" />
      </defs>

      {/* The house mark, printed at both ends of the top line, turned with
          its curve: the product's spade (the favicon's). Inside the line's
          own width, so it can never meet the dealer's cards or total. */}
      {([[-1, 212, 106], [1, 588, 106]] as const).map(([side, x, y]) => (
        <path
          key={side}
          data-testid="felt-emblem"
          transform={`translate(${x} ${y}) rotate(${-side * 16}) translate(-10.4 -19) scale(0.65)`}
          d={SPADE_PATH}
          fill="#ecc873"
          fillOpacity={0.9}
        />
      ))}

      {/* Box around the two lower lines */}
      <path d={BOX_PATH} fill="rgba(0,0,0,0.05)" stroke="rgba(212,168,71,0.6)" strokeWidth={1.8} />

      <text textAnchor="middle" style={{ fontWeight: 800, fontSize: 22, letterSpacing: '3px', fill: '#ecc873' }}>
        <textPath href={`#${top}`} startOffset="50%">{payLine}</textPath>
      </text>
      <text textAnchor="middle" style={{ fontWeight: 600, fontSize: 12, letterSpacing: '1px', fill: 'rgba(233,197,113,0.85)' }}>
        <textPath href={`#${mid}`} startOffset="50%">{dealerLine}</textPath>
      </text>
      <text textAnchor="middle" style={{ fontWeight: 800, fontSize: 15, letterSpacing: '2px', fill: '#ecc873' }}>
        <textPath href={`#${bot}`} startOffset="50%">INSURANCE PAYS 2 TO 1</textPath>
      </text>
    </svg>
  )
}
