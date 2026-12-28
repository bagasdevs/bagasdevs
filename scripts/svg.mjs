// Dotted pictures as SVG. A README runs no scripts, so every torn state of a picture is drawn
// beforehand, all of them stacked in one small PNG, and CSS jumps from one to the next.
import { readFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { makeTears } from './dither.mjs'

// The colours of the portfolio, plus one for empty days in the calendar.
export const GROUND = '#070a1e'
export const MID = '#2447ff'
export const LIGHT = '#cfd8ff'
export const ACCENT = '#ff7d68'
export const TEXT = '#eef1ff'
export const MUTED = '#a3aedb'
const DIM = '#0f1747'

// The colour of each cell value. In a cut-out 0 is see-through, and ground gets a value of its own.
export const SCENE = [GROUND, MID, LIGHT, ACCENT]
export const CUTOUT = [null, MID, LIGHT, ACCENT, GROUND, DIM]
export const INK = 4
export const EMPTY = 5

const font = (family, file) => {
  const data = readFileSync(new URL(`fonts/${file}.woff2`, import.meta.url), 'base64')
  return `@font-face{font-family:${family};src:url(data:font/woff2;base64,${data}) format('woff2')}`
}
export const DISPLAY = `${font('Display', 'antonio-300')}.display{font-family:Display,'Arial Narrow',sans-serif}`
export const BODY = `${font('Body', 'instrument-sans-400')}.body{font-family:Body,system-ui,sans-serif}`

export const svg = (width, height, css, content) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
  `<style>${css}.dots{image-rendering:pixelated}</style>${content}</svg>\n`

// The same numbers every run, so files only change when their content does.
export const seeded = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
}

function png(cells, width, inks) {
  const height = cells.length / width
  const bits = inks.length > 4 ? 4 : 2
  const perByte = 8 / bits
  const stride = 1 + Math.ceil(width / perByte) // every row starts with a filter byte, here 0 for none
  const rows = Buffer.alloc(stride * height)
  cells.forEach((cell, i) => {
    const x = i % width
    const y = (i - x) / width
    rows[y * stride + 1 + Math.floor(x / perByte)] |= cell << (8 - bits * ((x % perByte) + 1))
  })

  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(crc32(body), body.length + 4)
    return out
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([bits, 3], 8) // 3: colours come from a palette
  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', header),
    chunk('PLTE', Buffer.from(inks.map(ink => (ink ?? GROUND).slice(1)).join(''), 'hex')),
    chunk('tRNS', Buffer.from(inks.map(ink => (ink ? 255 : 0)))),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

// `dot` is the size of a cell in CSS pixels.
export function image(cells, width, inks, dot, attributes = '') {
  const data = png(cells, width, inks).toString('base64')
  const size = `width="${width * dot}" height="${(cells.length / width) * dot}"`
  return `<image class="dots" ${size} ${attributes} href="data:image/png;base64,${data}"/>`
}

// All frames in one image. Each has a spare row above and below, because a scaled browser may show
// a sliver of the neighbour: the edge once more for a full scene, nothing for a cut-out.
export function stack(frames, width, inks, dot, attributes = '') {
  const spare = row => (inks[0] ? row : new Uint8Array(width))
  const rows = frames.flatMap(cells => [spare(cells.subarray(0, width)), cells, spare(cells.subarray(-width))])
  return image(Buffer.concat(rows), width, inks, dot, `y="${-dot}" ${attributes}`)
}

// Where frame `n` of a stack starts; `height` in cells.
export const frameTop = (n, height, dot) => n * (height + 2) * dot

// `stops` are pairs of a time in seconds and the CSS that holds from then on.
export const jumps = (name, loop, stops) =>
  `.${name}{animation:${name} ${loop}s step-end infinite}@keyframes ${name}{` +
  stops.map(([at, css]) => `${+((at / loop) * 100).toFixed(3)}%{${css}}`).join('') +
  '}'

export const showFrame = (n, height, dot) => `transform:translateY(${-frameTop(n, height, dot)}px)`

// Shifts slices sideways; what leaves on one side comes back on the other. Ground stays dark, also
// in slices that turn to the accent colour.
export function torn(cells, width, tears) {
  const out = cells.slice()
  for (const { y, height, shift, accent } of tears) {
    for (let row = y; row < y + height; row++) {
      for (let x = 0; x < width; x++) {
        const cell = cells[row * width + ((((x - shift) % width) + width) % width)]
        out[row * width + x] = accent && cell && cell !== INK ? 3 : cell
      }
    }
  }
  return out
}

// A picture that tears now and then, like DitherImage.vue in the portfolio: a burst starts with many
// tears and loses some with every step.
export function tearing({ name, cells, width, inks, dot, loop, bursts, random }) {
  const height = cells.length / width
  const step = 0.07
  const frames = [cells]
  const stops = [[0, showFrame(0, height, dot)]]
  for (const { at, strength } of bursts) {
    for (let left = strength - 1; left > 0; left--) {
      stops.push([at + (strength - 1 - left) * step, showFrame(frames.length, height, dot)])
      frames.push(torn(cells, width, makeTears(height, left, random)))
    }
    stops.push([at + (strength - 1) * step, showFrame(0, height, dot)])
  }
  return {
    css: jumps(name, loop, stops),
    markup: `<svg width="${width * dot}" height="${height * dot}">` +
      `<g class="${name}">${stack(frames, width, inks, dot)}</g></svg>`
  }
}

// A card with two looks: its dots, and #photo, the same card in its own colours. It tears into larger
// slices, some with the other look. A burst with `hold` ends on the card in its own colours, whole,
// and after that many seconds another burst brings the dots back. Rows from `tearable` on never move.
export function shattering({ name, cells, width, x = 0, y = 0, loop, bursts, random, tearable }) {
  const dot = 2
  const step = 0.15 // large slices stay longer, at most 3 flashes a second (WCAG 2.3.1)
  const height = cells.length / width
  const frames = [cells]
  const stops = [[0, showFrame(0, height, dot)]]
  let photos = ''

  const addFrame = (inColour, tears) => {
    const rows = Array(height).fill({ shift: 0, inColour })
    for (const tear of tears) {
      rows.fill({ shift: tear.shift, inColour: tear.accent !== inColour }, tear.y, tear.y + tear.height)
    }
    const frame = torn(cells, width, tears.map(tear => ({ ...tear, accent: false })))
    for (let from = 0, to = 0; from < height; from = to) {
      const slice = rows[from]
      while (rows[to] === slice) to++
      if (!slice.inColour) continue
      frame.fill(0, from * width, to * width)
      const [w, h] = [width * dot, (to - from) * dot]
      photos += `<svg y="${frameTop(frames.length, height, dot) + from * dot}" width="${w}" height="${h}" ` +
        `viewBox="0 ${from * dot} ${w} ${h}"><use href="#photo" x="${slice.shift * dot}"/></svg>`
    }
    return showFrame(frames.push(frame) - 1, height, dot)
  }

  for (const { at, strength, hold } of bursts) {
    let time = at
    const breakInto = inColour => {
      for (let left = strength - 1; left > 0; left--, time += step) {
        const tears = makeTears(tearable ?? height, left * 2, random, { thickness: 0.12, reach: width * 0.18 })
        stops.push([time, addFrame(inColour, tears)])
      }
      stops.push([time, inColour ? addFrame(true, []) : showFrame(0, height, dot)])
    }
    if (hold) {
      breakInto(true)
      time += hold
    }
    breakInto(false)
  }
  return {
    css: jumps(name, loop, stops),
    markup: `<svg x="${x}" y="${y}" width="${width * dot}" height="${height * dot}">` +
      `<g class="${name}">${stack(frames, width, CUTOUT, dot)}${photos}</g></svg>`
  }
}
