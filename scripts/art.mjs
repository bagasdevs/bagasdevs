// Draws the pictures that stay the same: banner, divider and project cards.
// Run it by hand after a change: node scripts/art.mjs. Needs Node 22.2 or newer, and ffmpeg.
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { quantize } from './dither.mjs'
import {
  BODY, CUTOUT, DISPLAY, GROUND, INK, MUTED, SCENE, TEXT,
  image, seeded, shattering, svg, tearing
} from './svg.mjs'

const ARCH = 'https://raw.githubusercontent.com/bagasdevs/bagas/HEAD/src/assets/scenes/arch-1920.webp'
// The Rider-Waite tarot, drawn by Pamela Colman Smith, is in the public domain.
const TAROT = 'https://upload.wikimedia.org/wikipedia/commons'

// `gamma` below 1.5 brings out a dark scan.
const KNIGHT_OF_WANDS = { scan: '1/16/Wands12.jpg', gamma: 1.1 }
const PROJECTS = [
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

const pixels = (file, width, height, filter) =>
  ffmpeg(file, `${filter},scale=${width}:${height}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba')

// Fills the box like `object-fit: cover`; `down` is the part that stays in view, 0 for the top.
const cover = (width, height, down) =>
  `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=area,crop=${width}:${height}:(iw-ow)/2:(ih-oh)*${down}`

// A tarot card with round corners, once in dots and once in its own colours, as `shattering` needs it.
// The margins are clear, room for torn slices. `layout` is a filter that rearranges the scan.
async function tarot({ scan, gamma = 1.5 }, { width, height, margin, layout = 'null' }) {
  const file = await load(`${TAROT}/${scan}`)
  const dots = quantize(pixels(file, width, height, layout), width, height, { gamma })
  const corner = [5, 3, 2, 1, 1]
  const wide = width + 2 * margin
  const cells = new Uint8Array(wide * height)
  for (let y = 0; y < height; y++) {
    const cut = corner[Math.min(y, height - 1 - y)] ?? 0
    for (let x = cut; x < width - cut; x++) cells[y * wide + margin + x] = dots[y * width + x] || INK
  }

  const size = `x="${margin * 2}" width="${width * 2}" height="${height * 2}"`
  const colours = ffmpeg(
    file, `${layout},scale=${width * 3}:${height * 3}:flags=lanczos`,
    '-c:v', 'libwebp', '-quality', '60', '-f', 'webp'
  ).toString('base64')
  return {
    cells,
    width: wide,
    defs: `<defs><clipPath id="corners"><rect ${size} rx="9"/></clipPath>` +
      `<image id="photo" ${size} clip-path="url(#corners)" href="data:image/webp;base64,${colours}"/></defs>`
  }
}

async function banner() {
  const height = 342
  const loop = 20
  const random = seeded(7)

  const [w, h] = [228, height / 3]
  const arch = pixels(await load(ARCH), w, h, cover(w * 4, h * 4, 0.55))
  const scene = tearing({
    name: 'scene',
    cells: quantize(arch, w, h, { gain: 1.3, fade: { top: 0.12, bottom: 0.32, right: 0.22 } }),
    width: w, inks: SCENE, dot: 3, loop, random,
    bursts: [{ at: 0.4, strength: 9 }, { at: 9, strength: 5 }, { at: 15, strength: 5 }]
  })

  const { defs, ...knight } = await tarot(KNIGHT_OF_WANDS, { width: 88, height: 153, margin: 22 })
  const card = shattering({
    name: 'card', ...knight, x: 618, y: 18, loop, random,
    bursts: [{ at: 2, strength: 7, hold: 5 }, { at: 12, strength: 5 }, { at: 17, strength: 5 }]
  })
  return svg(
    WIDTH, height, scene.css + card.css,
    `${defs}<rect width="${WIDTH}" height="${height}" fill="${GROUND}"/>${scene.markup}${card.markup}`
  )
}

// The scan without its title, and in that place a dark plate with the project's name.
async function projectCard(project, index) {
  const [w, full] = [92, 160] // the scan, in dots of two pixels
  const [art, plate] = [140, 32] // rows kept of the scan, and rows below them
  const edge = 3 // of paper around the plate, from the foot of the scan
  const margin = 5
  const { defs, ...looks } = await tarot(project, {
    width: w, height: art + plate, margin,
    layout: `split[a][b];[a]crop=iw:ih*${art / full}:0:0[top];[b]crop=iw:ih*${plate / full}:0:ih-oh[foot];[top][foot]vstack`
  })
  const card = shattering({
    name: 'card', ...looks, tearable: art, loop: 20, random: seeded(index + 1),
    bursts: [{ at: 1 + index * 5, strength: 6, hold: 3.5 }] // one card after the other
  })

  const middle = `x="${w + 2 * margin}" text-anchor="middle"`
  return svg(
    (w + 2 * margin) * 2, (art + plate) * 2, DISPLAY + BODY + card.css,
    defs + card.markup +
    `<rect x="${(margin + edge) * 2}" y="${art * 2}" width="${(w - 2 * edge) * 2}" height="${(plate - edge) * 2}" fill="${GROUND}"/>` +
    `<text class="display" ${middle} y="${art * 2 + 29}" font-size="24" fill="${TEXT}">${project.name.toUpperCase()}</text>` +
    `<text class="body" ${middle} y="${art * 2 + 47}" font-size="12" fill="${MUTED}">${project.kind}</text>`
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
for (const [index, project] of PROJECTS.entries()) save(`card-${project.file}`, await projectCard(project, index))
