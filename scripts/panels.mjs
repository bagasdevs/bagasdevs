// Draws the panels with numbers from GitHub: stats, languages and the calendar.
import { makeTears } from './dither.mjs'
import {
  BODY, CUTOUT, DISPLAY, EMPTY, GROUND, INK, MUTED, TEXT,
  frameTop, image, jumps, seeded, showFrame, stack, svg, torn
} from './svg.mjs'

// Turns a tone from 0 to 2 into dots, in tiles of four by four.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const dotAt = (x, y, tone) => Math.floor(tone) + ((tone % 1) * 16 > BAYER[(y % 4) * 4 + (x % 4)] ? 1 : 0)

const draw = (width, height, cellAt) =>
  Uint8Array.from({ length: width * height }, (_, i) => cellAt(i % width, Math.floor(i / width)))

// A dark card with the paper edge of the tarot cards.
function panel(width, height) {
  const corner = [5, 3, 2, 1, 1]
  const cells = draw(width, height, (x, y) => {
    const [across, down] = [Math.min(x, width - 1 - x), Math.min(y, height - 1 - y)]
    if (across < (corner[down] ?? 0)) return 0
    return Math.min(across, down) < 3 ? dotAt(x, y, 1.5) : INK
  })
  return image(cells, width, CUTOUT, 2)
}

const label = (x, y, size, content, more = '') =>
  `<text class="display" x="${x}" y="${y}" font-size="${size}" fill="${TEXT}" ${more}>${content}</text>`
const small = (x, y, content, more = '') =>
  `<text class="body" x="${x}" y="${y}" font-size="13" fill="${MUTED}" ${more}>${content}</text>`

export function statsPanel(user) {
  const { repositories, contributionsCollection: year } = user
  const [w, h] = [207, 88]
  const rows = [
    ['Stars', repositories.nodes.reduce((sum, repo) => sum + repo.stargazerCount, 0)],
    ['Repositories', repositories.totalCount],
    ['Commits (1y)', year.totalCommitContributions],
    ['Pull requests (1y)', year.totalPullRequestContributions],
    ['Issues (1y)', year.totalIssueContributions]
  ]
  // The sun of the tarot: a bright disc, straight and wavy rays in turns.
  const [span, disc, tip] = [74, 19, 37]
  const sun = draw(span, span, (x, y) => {
    const [dx, dy] = [x + 0.5 - span / 2, y + 0.5 - span / 2]
    const away = Math.hypot(dx, dy)
    if (away < disc) return 2
    if (away < disc + 2) return 0
    const turn = (Math.atan2(dy, dx) / Math.PI) * 8 + 16.5
    const wavy = Math.floor(turn) % 2
    const bend = wavy ? Math.sin((away - disc) * 0.8) * 1.3 : 0
    const fromAxis = Math.abs((((turn % 1) - 0.5) * Math.PI * away) / 8 + bend)
    const halfWidth = wavy ? 1.1 : 3.2 * (1 - (away - disc) / (tip - disc))
    return away < tip && fromAxis < halfWidth ? (wavy ? 3 : 1) : 0
  })
  const total = String(year.contributionCalendar.totalContributions)
  const size = Math.min(38, 120 / total.length) // stays inside the disc
  const middle = 306
  return svg(
    w * 2, h * 2, DISPLAY + BODY,
    panel(w, h) + label(22, 38, 20, 'BAGASDEVS // STATS') +
    rows.map(([name, value], i) =>
      small(22, 66 + i * 23, name) + label(196, 67 + i * 23, 17, value, 'text-anchor="end"')).join('') +
    image(sun, span, CUTOUT, 2, `x="${middle - span}" y="6"`) +
    `<text class="display" x="${middle}" y="${80 + size * 0.43}" font-size="${size}" ` +
    `text-anchor="middle" fill="${GROUND}">${total}</text>` +
    small(middle, 162, 'contributions (1y)', 'text-anchor="middle"')
  )
}

export function languagesPanel(user) {
  const [w, h] = [207, 88]
  const sizes = {}
  for (const { node, size } of user.repositories.nodes.flatMap(repo => repo.languages.edges)) {
    sizes[node.name] = (sizes[node.name] ?? 0) + size
  }
  const top = Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 6)
  const sum = top.reduce((total, [, size]) => total + size, 0)

  // Three colours make six inks: solid, and mixed with a second one like a chessboard.
  const inks = [[1, 1], [2, 2], [3, 3], [1, 2], [1, INK], [3, INK]]
  const ink = (n, x, y) => inks[n][(x + y) % 2]

  const barWidth = 184
  let start = 0
  const ends = top.map(([, size]) => (start += (size / sum) * barWidth))
  const bar = draw(barWidth, 7, (x, y) => {
    const n = ends.findIndex(end => x < end)
    return n < 0 || x + 1 > ends[n] ? 0 : ink(n, x, y)
  })
  return svg(
    w * 2, h * 2, DISPLAY + BODY,
    panel(w, h) + label(22, 38, 20, 'TOP LANGUAGES') + image(bar, barWidth, CUTOUT, 2, 'x="23" y="58"') +
    top.map(([name, size], i) => {
      const x = 22 + (i % 2) * 190
      const y = 102 + Math.floor(i / 2) * 26
      return image(draw(6, 6, (dx, dy) => ink(i, dx, dy)), 6, CUTOUT, 2, `x="${x}" y="${y - 11}"`) +
        small(x + 20, y, name) +
        label(x + 180, y + 1, 16, `${((size / sum) * 100).toFixed(1)}%`, 'text-anchor="end"')
    }).join('')
  )
}

// The Fool and his dog, two poses each. k ground, b mid, i light, c accent.
const FOOL = [[
  '......................',
  '...........cc.........',
  '.........ccc.b........',
  '........cc.bbbb.......',
  '.ccc.......biii.......',
  'ccccc......iiki.......',
  'cckcc......iiiii......',
  'ccccc.......iii.......',
  '.cccii......ii........',
  '.....ii...bbbbb.......',
  '......ii.bbcbbbb......',
  '.......iibbbbbcbbi....',
  '........iibbbbb.bii...',
  '.........iibcbb..i....',
  '..........iiiiiiii....',
  '.........bbbbcb.......',
  '........bbcbbbbb......',
  '........bbbbbbcb......',
  '.........bbbbbb.......',
  '..........ii.ii.......',
  '.........ii...ii......',
  '........ii.....ii.....',
  '.......cc.......cc....',
  '.......ccc......ccc...'
], [
  '...........cc.........',
  '.........ccc.b........',
  '........cc.bbbb.......',
  '...........biii.......',
  '.ccc.......iiki.......',
  'ccccc......iiiii......',
  'cckcc.......iii.......',
  'ccccc.......ii........',
  '.cccii....bbbbb.......',
  '.....ii..bbcbbbb......',
  '......iibbbbbbcbbi....',
  '.......iibbbbbb.bii...',
  '........iibcbbb..i....',
  '.........iibbbb.......',
  '..........iiiiiiii....',
  '.........bbbbcb.......',
  '........bbcbbbbb......',
  '........bbbbbbcb......',
  '.........bbbbbb.......',
  '...........iii........',
  '...........iii........',
  '..........iiii........',
  '..........cccc........',
  '..........cc.ccc......'
]]
const DOG = [[
  '..........i.i...',
  'i.........iiii..',
  '.i.......iiikiii',
  '.i.......iiiiii.',
  '..iiiiiiiiiii...',
  '..iiiiiiiiiic...',
  '..iiiiiiiiii....',
  '..iii....iii....',
  '.ii.i....i.ii...',
  'ii...i..i...ii..'
], [
  '................',
  '.i........i.i...',
  'i.........iiii..',
  'i........iiikiii',
  '.i.......iiiiii.',
  '..iiiiiiiiiii...',
  '..iiiiiiiiiic...',
  '..iiiiiiiiii....',
  '...iii..iii.....',
  '...i.ii.i.ii....'
]]
const PENS = { '.': 0, b: 1, i: 2, c: 3, k: INK }

// Both in one frame, with room on the sides for torn slices.
const TEAM = { width: 66, height: 24, dog: 12, fool: 31, toe: 50 }

function team(fool, dog) {
  return draw(TEAM.width, TEAM.height, (x, y) => {
    const pen = fool[y][x - TEAM.fool] ?? dog[y - TEAM.height + dog.length]?.[x - TEAM.dog]
    return PENS[pen ?? '.']
  })
}

// Every day is a tile of four by four dots, brighter with more contributions. The Fool walks along
// the year, the week under his foot lights up, and at the edge, today, it all breaks apart.
export function calendarPanel(user) {
  const { weeks: all, totalContributions } = user.contributionsCollection.contributionCalendar
  const weeks = all.slice(-53)
  const [w, h] = [423, 118]
  const [dot, week] = [3, 15] // CSS pixels
  const [cols, rows] = [weeks.length * 5 - 1, 34]
  const [left, top] = [27, 92]
  const right = left + cols * dot
  const random = seeded(5)

  const brightness = count => (count ? Math.max(0.25, Math.min(1, Math.sqrt(count / 24))) * 2 : 0)
  const dayAt = (x, y, count) => dotAt(x, y, brightness(count)) || EMPTY
  const tiles = lit => draw(cols, rows, (x, y) => {
    const day = weeks[Math.floor(x / 5)].contributionDays.find(({ weekday }) => weekday === Math.floor(y / 5))
    if (!day || x % 5 === 4 || y % 5 === 4) return 0
    const cell = dayAt(x % 5, y % 5, day.contributionCount)
    return lit && cell !== EMPTY ? 3 : cell
  })

  const loop = 30
  const arrival = 25
  const jump = arrival + 0.8 // the Fool looks over the edge first
  const breaking = 6
  const step = 0.15
  const walk = [0, 0, 1, 1].map((pose, i) => team(FOOL[pose], DOG[i % 2]))
  const to = right - TEAM.toe * 2
  const from = -TEAM.width * 2 - (to % 2) // a whole number of steps, two pixels each
  const speed = (to - from) / arrival

  // Broken frames start with an empty one, which shows the whole calendar behind it.
  const breakUp = (cells, width, options) => [
    new Uint8Array(cells.length),
    ...Array.from({ length: breaking }, (_, n) =>
      torn(cells, width, makeTears(cells.length / width, (breaking - n) * 2, random, options)))
  ]
  const calendar = tiles(false)
  const brokenDays = breakUp(calendar.map(cell => cell || INK), cols, { thickness: 0.12, reach: 26 })
  const brokenTeam = breakUp(walk[0], TEAM.width, { thickness: 0.2, reach: 11 })
  const breakStops = (height, size) => [
    [0, showFrame(0, height, size)],
    ...Array.from({ length: breaking }, (_, n) => [jump + n * step, showFrame(n + 1, height, size)]),
    [jump + breaking * step, showFrame(0, height, size)]
  ]

  const css = jumps('week', loop, [
    [0, `transform:translateY(${dot - frameTop(1, rows, dot)}px)`],
    [week / speed, `transform:translateY(${dot}px)`],
    [week / speed + 0.12, 'transform:none']
  ]) +
    jumps('days', loop, breakStops(rows, dot)) +
    jumps('fall', loop, breakStops(TEAM.height, 2)) +
    jumps('step', 0.56, walk.map((_, n) => [n * 0.14, showFrame(n, TEAM.height, 2)])) +
    `.walk{animation:walk ${loop}s infinite}@keyframes walk{` +
    `0%{transform:translateX(${from}px);animation-timing-function:steps(${(to - from) / 2})}` +
    `${(arrival / loop) * 100}%{transform:translateX(${to}px);animation-timing-function:step-end}` +
    `${(jump / loop) * 100}%,to{transform:translateX(${w * 2}px)}}`

  const size = `width="${cols * dot}" height="${rows * dot}"`
  const teamSize = `width="${TEAM.width * 2}" height="${TEAM.height * 2}"`
  const ground = top - TEAM.height * 2
  const swatches = [0, 1, 5, 12, 24].map((count, i) =>
    image(draw(4, 4, (x, y) => dayAt(x, y, count)), 4, CUTOUT, dot, `x="${right - 111 + i * week}" y="204"`)).join('')

  return svg(
    w * 2, h * 2, DISPLAY + BODY + css,
    `<defs>${stack([calendar, tiles(true)], cols, CUTOUT, dot, 'id="tiles"')}</defs>` +
    panel(w, h) + label(left, 40, 20, `${totalContributions} CONTRIBUTIONS IN THE LAST YEAR`) +
    weeks.map((_, i) => {
      const reached = (left + i * week - TEAM.toe * 2 - from) / speed
      return `<svg x="${left + i * week}" y="${top}" width="12" height="${rows * dot}" ` +
        `viewBox="${i * week} 0 12 ${rows * dot}"><use href="#tiles" class="week" style="animation-delay:${reached.toFixed(2)}s"/></svg>`
    }).join('') +
    `<svg x="${left}" y="${top}" ${size}><g class="days">${stack(brokenDays, cols, CUTOUT, dot)}</g></svg>` +
    `<svg x="6" y="${ground}" width="${w * 2 - 12}" height="${TEAM.height * 2}" viewBox="6 0 ${w * 2 - 12} ${TEAM.height * 2}">` +
    `<g class="walk"><svg ${teamSize}><g class="step">${stack(walk, TEAM.width, CUTOUT, 2)}</g></svg></g>` +
    `<svg x="${to}" ${teamSize}><g class="fall">${stack(brokenTeam, TEAM.width, CUTOUT, 2)}</g></svg></svg>` +
    small(right - 118, 215, 'Less', 'text-anchor="end"') + swatches + small(right, 215, 'More', 'text-anchor="end"')
  )
}
