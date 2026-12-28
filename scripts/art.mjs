// Draws the pictures that stay the same: banner, divider and project cards.
// Run it by hand after a change: node scripts/art.mjs. Needs Node 22.2 or newer, and ffmpeg.
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { quantize } from './dither.mjs'
import {
  ACCENT, BODY, CUTOUT, DISPLAY, DISPLAY_THIN, GROUND, INK, MID, MUTED, SCENE, TEXT,
  image, jumps, seeded, svg, tearing
} from './svg.mjs'

const SCENES = 'https://raw.githubusercontent.com/bagasdevs/bagas/HEAD/src/assets/scenes'
// The Rider-Waite tarot, drawn by Pamela Colman Smith, is in the public domain.
const TAROT = 'https://upload.wikimedia.org/wikipedia/commons'

// `gamma` below 1.5 brings out a dark scan.
const CARDS = [
  { file: 'custom-providers', scan: 'd/de/RWS_Tarot_01_Magician.jpg', name: 'Custom Providers', kind: 'OpenCode plugin' },
  { file: 'eth-analyzer', scan: '3/3c/RWS_Tarot_10_Wheel_of_Fortune.jpg', name: 'ETH Analyzer', kind: 'LSTM vs Prophet' },
  { file: 'eduloan', scan: 'e/e0/RWS_Tarot_11_Justice.jpg', gamma: 0.8, name: 'EduLoan', kind: 'Smart contract' },
  { file: 'nozastore', scan: 'f/f5/RWS_Tarot_08_Strength.jpg', name: 'NozaStore', kind: 'Game top-up' }
]

const WIDTH = 846 // of a README on a profile page, in CSS pixels

async function load(url) {
  const response = await fetch(url, { headers: { 'User-Agent': 'bagasdevs-profile (github.com/bagasdevs/bagasdevs)' } })
  if (!response.ok) throw new Error(`${response.status} for ${url}`)
  return Buffer.from(await response.arrayBuffer())
}

function ffmpeg(input, filter, ...format) {
  const { error, status, stdout, stderr } = spawnSync(
    'ffmpeg', ['-v', 'error', '-i', '-', '-vf', filter, ...format, '-'],
    { input, maxBuffer: 2 ** 27 }
  )
  if (error) throw error
  if (status) throw new Error(stderr.toString())
  return stdout
}

const pixels = (file, width, height, filter = 'null') =>
  ffmpeg(file, `${filter},scale=${width}:${height}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba')

const photo = (file, width, height, attributes, filter = 'null') => {
  const data = ffmpeg(
    file, `${filter},scale=${width * 1.5}:${height * 1.5}:flags=lanczos`,
    '-c:v', 'libwebp', '-quality', '50', '-f', 'webp'
  ).toString('base64')
  return `<image id="photo" width="${width}" height="${height}" ${attributes} href="data:image/webp;base64,${data}"/>`
}

// Fills the box like `object-fit: cover`; `down` is the part that stays in view, 0 for the top.
const cover = (width, height, down) =>
  `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=area,crop=${width}:${height}:(iw-ow)/2:(ih-oh)*${down}`

// Slices of the name that flash in a colour, from GlitchText.vue in the portfolio:
// where they start and end, in shares of the height, and how far they jump, in font sizes.
const SLICES = [
  [[0.12, 0.29, -0.09], [0.66, 0.85, 0.1]],
  [[0.58, 0.78, 0.12], [0.08, 0.2, -0.07]],
  [[0.33, 0.45, -0.05], [0.48, 0.62, 0.13]],
  [[0.78, 0.94, 0.07], [0.2, 0.34, -0.06]],
  [[0.24, 0.32, -0.03], [0.84, 0.96, 0.04]]
]

function glitchName({ x, y, size, length, loop, starts }) {
  const height = Math.round(size * 1.05)
  const text = `<text id="name" class="display" x="${x}" y="${height - 12}" font-size="${size}" ` +
    `textLength="${length}" lengthAdjust="spacingAndGlyphs">I’M BAGAS</text>`
  const frames = SLICES.map((slices, n) => slices.map(([from, to, jump], i) => {
    const top = from * height
    const tall = (to - from) * height
    return `<svg y="${(n + 1) * height + top}" width="${WIDTH}" height="${tall}" viewBox="0 ${top} ${WIDTH} ${tall}">` +
      `<use href="#name" x="${jump * size}" fill="${i ? MID : ACCENT}"/></svg>`
  }).join('')).join('')
  const show = n => `transform:translateY(${-n * height}px)`
  const stops = starts.flatMap(start => [...SLICES.map((_, n) => [start + n * 0.124, show(n + 1)]), [start + 0.62, show(0)]])
  return {
    css: jumps('name', loop, [[0, show(0)], ...stops]),
    markup: `<defs>${text}</defs>` +
      `<use href="#name" y="${y}" fill="${TEXT}" stroke="${GROUND}" stroke-width="5" paint-order="stroke"/>` +
      `<svg y="${y}" width="${WIDTH}" height="${height}"><g class="name">${frames}</g></svg>`
  }
}

async function banner() {
  const height = 342
  const loop = 20
  const random = seeded(7)

  const [w, h] = [228, height / 3]
  const arch = pixels(await load(`${SCENES}/arch-1920.webp`), w, h, cover(w * 4, h * 4, 0.55))
  const scene = tearing({
    name: 'scene',
    cells: quantize(arch, w, h, { gain: 1.3, fade: { top: 0.12, bottom: 0.32, right: 0.22 } }),
    width: w, inks: SCENE, dot: 3, loop, random,
    bursts: [{ at: 0.4, strength: 9 }, { at: 8, strength: 5 }, { at: 14.5, strength: 5 }]
  })

  // The file has clear margins, a quarter of the card's width on each side, for torn slices.
  const [cw, ch] = [133, 153]
  const scan = await load(`${SCENES}/fool.webp`)
  const fool = pixels(scan, cw, ch)
  const cells = quantize(fool, cw, ch, { gamma: 1.5 }).map((cell, i) => (fool[i * 4 + 3] < 128 ? 0 : cell || INK))
  const card = tearing({
    name: 'fool', cells, width: cw, inks: CUTOUT, dot: 2, x: 618, y: 18, loop, random, photo: 'photo',
    bursts: [{ at: 0.4, strength: 9 }, { at: 5, strength: 5 }, { at: 11, strength: 5 }, { at: 17, strength: 5 }]
  })

  const name = glitchName({ x: 24, y: 219, size: 98, length: 338, loop, starts: [0.4, 11] })
  return svg(
    WIDTH, height, DISPLAY_THIN + scene.css + card.css + name.css,
    `<defs>${photo(scan, cw * 2, ch * 2, '')}</defs><rect width="${WIDTH}" height="${height}" fill="${GROUND}"/>` +
    scene.markup + card.markup + name.markup
  )
}

// The scan down to its title, then a dark plate with a paper edge for the project's name.
async function card({ scan, name, kind, gamma = 1.5 }, index) {
  const [w, full] = [92, 160] // the scan, in dots like everything here
  const [art, plate] = [140, 32] // rows kept of the scan, and rows below them
  const edge = 3
  const margin = 5 // room beside the card for torn slices
  const height = art + plate
  const file = await load(`${TAROT}/${scan}`)

  const paper = [222, 212, 200, 255]
  const rgba = new Uint8Array(w * height * 4)
  rgba.set(pixels(file, w, full).subarray(0, w * art * 4))
  for (let i = w * art; i < w * height; i++) rgba.set(paper, i * 4)
  const dots = quantize(rgba, w, height, { gamma })

  const corner = [5, 3, 2, 1, 1]
  const wide = w + 2 * margin
  const cells = new Uint8Array(wide * height)
  for (let y = 0; y < height; y++) {
    const cut = corner[Math.min(y, height - 1 - y)] ?? 0
    const onPlate = y >= art && y < height - edge
    for (let x = cut; x < w - cut; x++) {
      const written = onPlate && x >= edge && x < w - edge
      cells[y * wide + margin + x] = written ? INK : dots[y * w + x] || INK
    }
  }

  const split = wide * art
  const top = tearing({
    name: 'art', cells: cells.subarray(0, split), width: wide, inks: CUTOUT, dot: 2, photo: 'photo',
    loop: 16, random: seeded(index + 1), bursts: [{ at: 2 + index * 4, strength: 7 }]
  })
  const centre = `x="${wide}" text-anchor="middle"`
  const clip = `<clipPath id="corners"><rect x="${margin * 2}" width="${w * 2}" height="${full * 2}" rx="9"/></clipPath>`
  const colours = photo(file, w * 2, art * 2, `x="${margin * 2}" clip-path="url(#corners)"`, `crop=iw:ih*${art / full}:0:0`)
  return svg(
    wide * 2, height * 2, DISPLAY + BODY + top.css,
    `<defs>${clip}${colours}</defs>${image(cells.subarray(split), wide, CUTOUT, 2, `y="${art * 2}"`)}${top.markup}` +
    `<text class="display" ${centre} y="${art * 2 + 29}" font-size="24" fill="${TEXT}">${name.toUpperCase()}</text>` +
    `<text class="body" ${centre} y="${art * 2 + 47}" font-size="12" fill="${MUTED}">${kind}</text>`
  )
}

// A line of dots that thins out to both sides; see-through, so it suits a light page too.
function divider() {
  const [w, h] = [282, 8]
  const cells = quantize(new Uint8Array(w * h * 4).fill(128), w, h, {
    fade: { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5 }
  })
  return svg(WIDTH, h * 3, '', image(cells, w, CUTOUT, 3))
}

const save = (file, content) => writeFileSync(new URL(`../assets/${file}.svg`, import.meta.url), content)

mkdirSync(new URL('../assets/', import.meta.url), { recursive: true })
save('banner', await banner())
save('divider', divider())
for (const [index, project] of CARDS.entries()) save(`card-${project.file}`, await card(project, index))
