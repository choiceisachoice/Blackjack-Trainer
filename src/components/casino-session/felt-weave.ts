/**
 * The felt's weave as a CSS `background-image`: one 180px tile of fractal
 * noise, seamless (`stitchTiles`), grey so it only lightens and darkens the
 * green it is blended into. A data URI, which the CSP's `img-src data:`
 * allows; the browser rasterises it once and repeats it.
 */
export const FELT_WEAVE: string = (() => {
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'>" +
    "<filter id='w'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/>" +
    "<feColorMatrix type='saturate' values='0'/></filter>" +
    "<rect width='100%' height='100%' filter='url(%23w)'/></svg>"
  return `url("data:image/svg+xml;utf8,${svg}")`
})()
