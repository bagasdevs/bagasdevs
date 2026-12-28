// Picture maths from the portfolio: github.com/bagasdevs/bagas, src/lib/dither.mjs.
// Pixels in, palette cells out. Cell values: 0 ground, 1 mid, 2 light, 3 accent.

const TILE = 8

const THRESHOLDS = (() => {
  let matrix = [[0]]
  while (matrix.length < TILE) {
    matrix = [
      ...matrix.map(row => [...row.map(v => 4 * v), ...row.map(v => 4 * v + 2)]),
      ...matrix.map(row => [...row.map(v => 4 * v + 3), ...row.map(v => 4 * v + 1)])
    ]
  }
  return Float32Array.from(matrix.flat(), v => (v + 0.5) / (TILE * TILE))
})()

// How much stronger red must be than the next channel to count as accent.
// Skin and gold sit near 0.25, red velvet and coral grass above 0.45.
const REDNESS = 0.38

const smoothstep = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

function edgeRamp(size, start = 0, end = 0) {
  return Float32Array.from({ length: size }, (_, i) => {
    const p = (i + 0.5) / size
    return (start ? smoothstep(p / start) : 1) * (end ? smoothstep((1 - p) / end) : 1)
  })
}

export function quantize(rgba, w, h, { gamma = 1, gain = 1, fade = {} } = {}) {
  const cells = new Uint8Array(w * h)
  const tones = Float32Array.from({ length: 256 }, (_, luma) => 2 * Math.min(1, (luma / 255) * gain) ** gamma)
  const rampX = edgeRamp(w, fade.left, fade.right)
  const rampY = edgeRamp(h, fade.top, fade.bottom)
  for (let y = 0, i = 0; y < h; y++) {
    const tileRow = (y % TILE) * TILE
    for (let x = 0; x < w; x++, i++) {
      const r = rgba[i * 4]
      const g = rgba[i * 4 + 1]
      const b = rgba[i * 4 + 2]
      // Rec. 709 luma in 8 bits; the weights add up to 256.
      const tone = tones[(54 * r + 183 * g + 19 * b) >> 8] * rampX[x] * rampY[y]
      const base = tone >= 1 ? 1 : 0
      const cell = base + (tone - base > THRESHOLDS[tileRow + (x % TILE)] ? 1 : 0)
      cells[i] = cell && r - Math.max(g, b) > REDNESS * r ? 3 : cell
    }
  }
  return cells
}

// `thickness` is the tallest tear as a share of the height, `reach` the longest throw in cells.
export function makeTears(h, count, random, { thickness = 0.06, reach = 24 } = {}) {
  return Array.from({ length: count }, () => {
    const height = 1 + Math.floor(random() * Math.max(1, h * thickness))
    return {
      y: Math.floor(random() * (h - height + 1)),
      height,
      shift: Math.round((random() * 2 - 1) * reach),
      accent: random() < 0.25
    }
  })
}
