import { FELT_WEAVE } from './felt-weave'

/**
 * What is printed into the cloth, under everything on the table: the weave,
 * the light falling off towards the rail, and the gold pinstripe that follows
 * the rim a hand's width inside it — the three things that make a green
 * rectangle read as a casino layout.
 *
 * Painted behind the table's content (`z-index: -1` inside the table's own
 * stacking context, which its `transform` creates), it never takes a click
 * and never covers a card. The weave is one small tile drawn once by the
 * browser and repeated, not a filter over the whole scene; the print sits on
 * a layer of its own with no blend mode, so a card moving across the felt
 * repaints nothing under it.
 */
export function FeltPrint() {
  return (
    <div
      aria-hidden
      data-testid="felt-print"
      className="absolute inset-0 pointer-events-none overflow-hidden"
      // Its own compositor layer, painted once: a card sliding over the felt
      // moves on top of it and repaints nothing underneath.
      style={{ zIndex: -1, borderRadius: 'inherit', willChange: 'transform' }}
    >
      {/*
        The weave: fine and faint, laid on in ordinary alpha. It was blended
        with `soft-light` at first, and a blend mode makes the browser paint
        the cloth again under every frame of every card that moves across it:
        measured on 9 Dec 2026 (4× CPU throttle, four hands), long tasks went
        from 38 to 93 and raster time tripled.
      */}
      <div
        className="absolute inset-0"
        style={{ backgroundImage: FELT_WEAVE, backgroundSize: '180px 180px' }}
      />
      {/* Light over the middle of the table, falling off towards the rail. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 62% 58% at 50% 42%, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0) 60%),' +
            'radial-gradient(ellipse 85% 95% at 50% 40%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.30) 100%)',
        }}
      />
      {/* The pinstripe, a hand's width inside the rail. */}
      <div
        className="absolute"
        style={{
          inset: 9,
          borderRadius: 'inherit',
          border: '1.5px solid rgba(212,168,71,0.32)',
          boxShadow: '0 0 0 3px rgba(0,0,0,0.06)',
        }}
      />
    </div>
  )
}
