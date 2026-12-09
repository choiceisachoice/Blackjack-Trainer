/**
 * The felt's weave as a CSS `background-image`: one 180px tile of fractal
 * noise, seamless (`stitchTiles`), turned into white specks of varying,
 * small opacity (the noise drives the alpha; the colour is white), so it
 * lifts the fibres of the green without a blend mode. A data URI, which the CSP's `img-src data:`
 * allows; the browser rasterises it once and repeats it. Its strength is
 * baked into the matrix, so the page carries no `opacity: 0.x` style — the
 * prerender test reads any such style as hidden content.
 */
export const FELT_WEAVE: string = (() => {
  const svg =
    "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'>" +
    "<filter id='w'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/>" +
    "<feColorMatrix type='matrix' values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.27 -0.055'/></filter>" +
    "<rect width='100%' height='100%' filter='url(%23w)'/></svg>"
  return `url("data:image/svg+xml;utf8,${svg}")`
})()
