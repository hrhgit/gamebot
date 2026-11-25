// 字符地图：把一片地方画成 roguelike 那样的一张字符画，画在 canvas 上。
//
// 每个地方是一个“格子块”（内部 IW×IH 个字符格），块与块之间隔一行/一列边界：
//   两边连通（看 exits）→ 户外就敞开，屋子就开门 +
//   不连通             → 屋子是墙 #，户外是篱笆 ┆ ┄
// 中文字占两格宽，ASCII 占一格：每个字自己摆在格子里，所以和字体的实际宽度无关，一定对齐。
// 位置只用来摆放（x/y），连不连通只看 exits。

import { exitList, thingsAt, PLAYER } from '../../world/engine/model.mjs'

export const IW = 12, IH = 5            // 一个地方的内部宽高（字符格）
export const PW = IW + 1, PH = IH + 1   // 步长（含一条边界）
export const MX = 6, MY = 2             // 四周留白

const isWide = ch => {
  const c = ch.codePointAt(0)
  return (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) ||
    (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) ||
    (c >= 0xffe0 && c <= 0xffe6) || c >= 0x20000
}
export const textWidth = text => [...text].reduce((sum, ch) => sum + (isWide(ch) ? 2 : 1), 0)

const BUILDING = new Set(['shop', 'inn', 'chapel', 'house', 'church', 'room', 'castle', 'tower', 'stable', 'corridor', 'stairs', 'door', 'cave'])
const PAVED = new Set(['square', 'market', 'street', 'gate'])
const WATERY = new Set(['wharf', 'shore', 'lake'])
const isBuilding = place => place && BUILDING.has(place.placeKind)
const DIRS = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }
const ARROW = { north: '↑', south: '↓', east: '→', west: '←', up: '<', down: '>' }

// ---------- 调色 ----------
// 有限的几种颜色；昼夜只换整体色调。
const BASE = {
  bg: '#0e100c', grass: '#4e7a3a', grassDim: '#33502a', wheat: '#b59a4a', tree: '#3f8a4a', path: '#a88a5c',
  paved: '#7d7a70', floor: '#7a5c3a', wall: '#9a948a', wood: '#a87a46', door: '#d9a35a', water: '#3f7fb5', waterHi: '#7fb8e0',
  fence: '#7a6a4a', label: '#8f9a86', labelHere: '#f2ead0', person: '#ffd75f', creature: '#ffaf5f', item: '#5fd7d7',
  fixed: '#c39bd3', player: '#ffffff', arrow: '#e8e070', fire: '#ff8a3a', fireHi: '#ffd060', sand: '#b8a57a', dim: '#4a4f44',
}
const PHASES = {
  dawn: { bg: '#121018', tint: '#c9a0ff', amount: 0.18, dark: 0.08 },
  day: { bg: '#0e100c', tint: '#ffffff', amount: 0, dark: 0 },
  dusk: { bg: '#170f0a', tint: '#ff9a50', amount: 0.25, dark: 0.12 },
  night: { bg: '#06080f', tint: '#3a5aa8', amount: 0.5, dark: 0.42 },
}
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
const toHex = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t))
function paletteFor(phase) {
  const p = PHASES[phase] ?? PHASES.day
  const out = { bg: p.bg }
  for (const [key, color] of Object.entries(BASE)) {
    if (key === 'bg') continue
    // 人、火和你自己不染色太深：夜里也要认得出来
    const keep = ['player', 'fire', 'fireHi', 'arrow'].includes(key) ? 0.3 : ['person', 'creature', 'labelHere'].includes(key) ? 0.6 : 1
    out[key] = mix(mix(color, p.tint, p.amount * keep), '#000000', p.dark * keep)
  }
  return out
}
export function phaseOf(state) {
  if (state.facts.includes('night(world)')) return 'night'
  const hour = state.numbers['hour(world)'] ?? 12
  if (hour >= 5 && hour < 8) return 'dawn'
  if (hour >= 17 && hour < 20) return 'dusk'
  if (hour >= 20 || hour < 5) return 'night'
  return 'day'
}

const hash = (x, y) => {
  let h = (x * 374761393 + y * 668265263) | 0
  h = (h ^ (h >>> 13)) * 1274126177
  return ((h ^ (h >>> 16)) >>> 0) % 1000
}

// ---------- 画布上的字符缓冲 ----------
class Buffer {
  constructor(cols, rows) {
    this.cols = cols; this.rows = rows
    this.cells = Array.from({ length: cols * rows }, () => ({ ch: ' ', fg: null, bg: null, wide: false, cont: false, glow: 0 }))
  }
  at(x, y) { return x >= 0 && y >= 0 && x < this.cols && y < this.rows ? this.cells[y * this.cols + x] : null }
  put(x, y, ch, fg, opts = {}) {
    const cell = this.at(x, y)
    if (!cell) return
    const wide = isWide(ch)
    if (cell.cont) { const head = this.at(x - 1, y); if (head) Object.assign(head, { ch: ' ', wide: false }) }
    if (cell.wide) { const tail = this.at(x + 1, y); if (tail) Object.assign(tail, { ch: ' ', cont: false }) }
    Object.assign(cell, { ch, fg, wide, cont: false, glow: opts.glow ?? 0 })
    if (opts.bg !== undefined) cell.bg = opts.bg
    if (wide) {
      const tail = this.at(x + 1, y)
      if (tail) {
        if (tail.wide) { const after = this.at(x + 2, y); if (after) Object.assign(after, { ch: ' ', cont: false }) }
        Object.assign(tail, { ch: '', wide: false, cont: true })
        if (opts.bg !== undefined) tail.bg = opts.bg
      }
    }
  }
  text(x, y, text, fg, opts) { for (const ch of text) { this.put(x, y, ch, fg, opts); x += isWide(ch) ? 2 : 1 } }
  bg(x, y, color) { const cell = this.at(x, y); if (cell) cell.bg = color }
}

const shortName = name => (textWidth(name) <= IW ? name : String(name).split('·').pop())
const glyphOf = name => [...String(name ?? '?')].at(-1) ?? '?'
const LIGHT_WORDS = /炉|火|烛|灯/

/**
 * 算出这一帧要画的东西：视窗、每个地方块的位置、谁在哪儿。
 * view = { area, x0, y0, w, h }
 */
export function layout(state, world, view) {
  const cols = view.w * PW + 1 + MX * 2
  const rows = view.h * PH + 1 + MY * 2
  const grid = new Map()
  for (const place of world.places) {
    if (place.area !== view.area) continue
    const gx = place.x - view.x0, gy = place.y - view.y0
    if (gx < 0 || gy < 0 || gx >= view.w || gy >= view.h) continue
    grid.set(`${gx},${gy}`, place)
  }
  const tileOrigin = (gx, gy) => [MX + 1 + gx * PW, MY + 1 + gy * PH]
  const tileOf = id => { for (const [key, place] of grid) if (place.id === id) return key.split(',').map(Number); return null }
  return { cols, rows, grid, tileOrigin, tileOf, view }
}

// 一个地方里，人和东西摆在哪几个位置（内部坐标）。你自己总在 (5,2)。
const SLOTS = [[2, 2], [8, 2], [2, 4], [8, 4], [5, 4], [0, 3], [10, 3], [3, 1], [7, 1], [0, 1], [10, 1]]
export const PLAYER_SLOT = [5, 2]

/** 这一格里的人和东西，排好顺序（人在前，然后能拿的，最后是钉死的），附上摆放位置。 */
export function occupantsOf(state, world, place) {
  const ids = thingsAt(state, place.id).filter(id => id !== PLAYER)
  const rank = id => (world.isPerson(id) ? 0 : world.isCharacter(id) ? 1 : world.things.get(id)?.fixed ? 3 : 2)
  ids.sort((a, b) => rank(a) - rank(b))
  return ids.map((id, index) => ({ id, rank: rank(id), slot: SLOTS[index] ?? null }))
}

/**
 * 画一帧。
 * opts: { now, playerPos: [cellX, cellY] | null（走动动画中的位置）, target: id, phase }
 * 返回点击用的热区：[{ x, y, w, id }]
 */
export function render(ctx, cw, chH, state, world, lay, opts) {
  const { cols, rows, grid, tileOrigin } = lay
  const phase = opts.phase
  const pal = paletteFor(phase)
  const buf = new Buffer(cols, rows)
  const now = opts.now ?? 0
  const tick = Math.floor(now / 700)
  const here = state.facts.find(f => f.startsWith('at(player, '))?.slice('at(player, '.length, -1)
  const hot = []
  const lights = []

  const placeAt = (gx, gy) => grid.get(`${gx},${gy}`) ?? null
  const linked = (a, b) => a && b && (exitList(a).some(e => e.to === b.id) || exitList(b).some(e => e.to === a.id))

  // 哪一边的留白画成河：挨着埠头/河岸/湖的那一边
  const watery = place => place && (WATERY.has(place.placeKind) || /河|湖|岸/.test(place.name))
  const waterSide = { east: false, west: false, north: false, south: false }
  for (const [key, place] of grid) {
    const [gx, gy] = key.split(',').map(Number)
    if (!watery(place)) continue
    if (gx === lay.view.w - 1 && !placeAt(gx + 1, gy)) waterSide.east = true
    if (gx === 0) waterSide.west = true
    if (gy === 0) waterSide.north = true
    if (gy === lay.view.h - 1) waterSide.south = true
  }
  // 只有真正挨着水的那几种才算（田“靠河”只是名字），东边至少要有一处埠头/河岸
  for (const side of Object.keys(waterSide)) {
    if (!waterSide[side]) continue
    const touching = [...grid.entries()].some(([key, place]) => {
      const [gx, gy] = key.split(',').map(Number)
      const edge = side === 'east' ? gx === lay.view.w - 1 : side === 'west' ? gx === 0 : side === 'north' ? gy === 0 : gy === lay.view.h - 1
      return edge && WATERY.has(place.placeKind)
    })
    waterSide[side] = touching
  }

  const water = (x, y) => {
    const h = hash(x, y)
    const phaseShift = (tick + (h % 3)) % 3
    const ch = phaseShift === 0 ? '≈' : h % 2 ? '~' : ' '
    buf.put(x, y, ch, (h + tick) % 5 === 0 ? pal.waterHi : pal.water)
  }
  const wild = (x, y) => {
    const h = hash(x, y)
    if (h < 40) buf.put(x, y, '♣', pal.tree)
    else if (h < 90) buf.put(x, y, '"', pal.grassDim)
    else if (h < 140) buf.put(x, y, ',', pal.grassDim)
    else if (h < 160) buf.put(x, y, '.', pal.dim)
  }

  // 1. 底子：留白和没有地方的格子
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const inEast = x >= cols - MX, inWest = x < MX, inNorth = y < MY, inSouth = y >= rows - MY
      if ((inEast && waterSide.east) || (inWest && waterSide.west) || (inNorth && waterSide.north) || (inSouth && waterSide.south)) water(x, y)
      else wild(x, y)
    }
  }

  // 2. 每个地方的内部
  for (const [key, place] of grid) {
    const [gx, gy] = key.split(',').map(Number)
    const [ox, oy] = tileOrigin(gx, gy)
    const kind = place.placeKind
    for (let iy = -1; iy <= IH; iy++) {
      for (let ix = -1; ix <= IW; ix++) {
        const x = ox + ix, y = oy + iy
        const edge = iy < 0 || iy >= IH || ix < 0 || ix >= IW
        if (edge) continue
        const h = hash(x, y)
        if (BUILDING.has(kind)) {
          if (kind === 'cave') buf.put(x, y, h < 300 ? '.' : ' ', pal.dim)
          else buf.put(x, y, h < 520 ? '.' : ' ', pal.floor)
        } else if (PAVED.has(kind)) {
          buf.put(x, y, (x + y) % 2 === 0 ? '·' : ' ', pal.paved)
        } else if (kind === 'field') {
          buf.put(x, y, iy % 2 === 0 ? (h < 700 ? '"' : ',') : (h < 200 ? ',' : ' '), pal.wheat)
        } else if (kind === 'wharf') {
          buf.put(x, y, '=', pal.wood)
        } else if (kind === 'lake') {
          water(x, y)
        } else if (kind === 'shore') {
          buf.put(x, y, h < 400 ? '.' : h < 550 ? ',' : ' ', pal.sand)
        } else if (kind === 'grove' || kind === 'forest') {
          buf.put(x, y, h < 380 ? (h % 2 ? '♣' : '♠') : h < 520 ? '"' : ' ', h < 380 ? pal.tree : pal.grassDim)
        } else if (kind === 'marsh') {
          if (h < 300) water(x, y); else buf.put(x, y, h < 600 ? '"' : ' ', pal.grass)
        } else if (kind === 'wasteland') {
          buf.put(x, y, h < 120 ? '.' : h < 170 ? '^' : h < 220 ? ',' : ' ', pal.dim)
        } else {
          // 路、小径：草地底子
          buf.put(x, y, h < 120 ? '"' : h < 220 ? ',' : ' ', pal.grassDim)
        }
      }
    }
  }

  // 3. 路：户外的地方从中心往每个连通的方向铺一条
  const roadish = place => place && !BUILDING.has(place.placeKind) && !PAVED.has(place.placeKind) && place.placeKind !== 'wharf'
  for (const [key, place] of grid) {
    if (!roadish(place)) continue
    const [gx, gy] = key.split(',').map(Number)
    const [ox, oy] = tileOrigin(gx, gy)
    const cx = ox + 5, cy = oy + 2
    const pathCh = place.placeKind === 'field' ? '░' : '░'
    for (const exit of exitList(place)) {
      const d = DIRS[exit.direction]
      if (!d) continue
      const len = d[0] ? IW / 2 + 1 : IH / 2 + 1
      for (let i = 0; i <= len; i++) {
        if (d[0]) { const x = cx + (d[0] > 0 ? 1 : 0) + d[0] * i; buf.put(x, cy, pathCh, pal.path) }
        else { const y = cy + d[1] * i; buf.put(cx, y, pathCh, pal.path); buf.put(cx + 1, y, pathCh, pal.path) }
      }
    }
    buf.put(cx, cy, '░', pal.path); buf.put(cx + 1, cy, '░', pal.path)
  }

  // 4. 边界：墙、门、篱笆、敞开
  for (const [key, place] of grid) {
    const [gx, gy] = key.split(',').map(Number)
    const [ox, oy] = tileOrigin(gx, gy)
    // 只画右边和下边（以及最左、最上一排的左、上边），这样每条边界只画一次
    const sides = [['east', gx + 1, gy], ['south', gx, gy + 1]]
    if (!placeAt(gx - 1, gy)) sides.push(['west', gx - 1, gy])
    if (!placeAt(gx, gy - 1)) sides.push(['north', gx, gy - 1])
    for (const [side, nx, ny] of sides) {
      const other = placeAt(nx, ny)
      const open = linked(place, other)
      const building = isBuilding(place) || isBuilding(other)
      const horizontal = side === 'north' || side === 'south'
      const line = []
      if (horizontal) {
        const y = side === 'north' ? oy - 1 : oy + IH
        for (let ix = -1; ix <= IW; ix++) line.push([ox + ix, y])
      } else {
        const x = side === 'west' ? ox - 1 : ox + IW
        for (let iy = -1; iy <= IH; iy++) line.push([x, oy + iy])
      }
      const mid = horizontal ? [5, 6] : [3]   // 门的位置（line 下标，含角）
      line.forEach(([x, y], i) => {
        const corner = i === 0 || i === line.length - 1
        if (open && !building) {
          // 户外连通：不画边界（留着底子/路），只有角上放一点草
          if (corner && !buf.at(x, y)?.ch.trim()) buf.put(x, y, ',', pal.grassDim)
          if (!corner && !roadish(place) && !roadish(other)) {
            // 两块铺地/田连着：边界接着画底纹
            const kind = place.placeKind
            if (PAVED.has(kind)) buf.put(x, y, (x + y) % 2 === 0 ? '·' : ' ', pal.paved)
            else if (kind === 'wharf') buf.put(x, y, '=', pal.wood)
          }
          return
        }
        if (open && building && mid.includes(i)) {
          if (horizontal) buf.put(x, y, i === mid[0] ? '+' : '+', pal.door)
          else buf.put(x, y, '+', pal.door)
          return
        }
        if (building) { buf.put(x, y, '#', pal.wall); return }
        if (!other) return  // 外面是荒地：底子已经画了
        if (corner) { buf.put(x, y, '+', pal.fence); return }
        buf.put(x, y, horizontal ? (i % 2 ? '┄' : ' ') : '┆', pal.fence)
      })
    }
  }

  // 5. 通往画面外 / 不相邻地方的路：在边上画箭头，留白里写去处
  for (const [key, place] of grid) {
    const [gx, gy] = key.split(',').map(Number)
    const [ox, oy] = tileOrigin(gx, gy)
    for (const exit of exitList(place)) {
      const d = DIRS[exit.direction]
      const target = world.things.get(exit.to)
      if (d) {
        const neighbor = placeAt(gx + d[0], gy + d[1])
        if (neighbor && neighbor.id === exit.to) continue
        const name = target?.name ?? world.name(exit.to)
        const isEdge = !neighbor
        let ax, ay
        if (d[0]) { ax = d[0] > 0 ? ox + IW : ox - 1; ay = oy + 2 } else { ax = ox + 5; ay = d[1] > 0 ? oy + IH : oy - 1 }
        buf.put(ax, ay, ARROW[exit.direction], pal.arrow, { glow: 0.6 })
        if (d[1] === 0 && d[0] === 0) continue
        if (!isEdge) continue
        // 在外侧写去处
        if (d[1]) {
          const label = shortName(name)
          const ly = d[1] > 0 ? ay + 1 : ay - 1
          const lx = Math.max(0, ax + 1 - Math.floor(textWidth(label) / 2))
          buf.put(ax, ly, ARROW[exit.direction], pal.arrow)
          buf.text(ax + 1, ly, label, pal.label, { bg: pal.bg })
        } else {
          // 东西两边竖着写
          const label = [...shortName(name)].filter(ch => ch !== '·').slice(0, 5)
          const lx = d[0] > 0 ? ax + 2 : ax - 3
          buf.put(lx, ay, ARROW[exit.direction], pal.arrow, { bg: pal.bg })
          label.forEach((ch, i) => buf.put(lx, ay + 1 + i, ch, pal.label, { bg: pal.bg }))
        }
      } else if (ARROW[exit.direction]) {
        buf.put(ox + IW - 1, oy + IH - 1, ARROW[exit.direction], pal.arrow, { glow: 0.6 })
      }
    }
  }

  // 6. 人和东西、名字、你自己
  const night = phase === 'night'
  for (const [key, place] of grid) {
    const [gx, gy] = key.split(',').map(Number)
    const [ox, oy] = tileOrigin(gx, gy)
    const isHere = place.id === here
    const label = shortName(place.name)
    const lx = ox + Math.floor((IW - textWidth(label)) / 2)
    // 名字那一行先清掉底纹，字才不会和麦穗、石板糊在一起
    for (let x = lx - 1; x <= lx + textWidth(label); x++) if (x >= ox && x < ox + IW) buf.put(x, oy, ' ', null)
    if (isHere) {
      buf.text(lx - 1, oy, ' ' + label + ' ', pal.bg, { bg: pal.labelHere })
    } else {
      buf.text(lx, oy, label, pal.label)
    }
    const occupants = occupantsOf(state, world, place)
    let overflow = 0
    for (const occ of occupants) {
      if (!occ.slot) { overflow++; continue }
      const name = world.name(occ.id)
      const thing = world.things.get(occ.id)
      if (LIGHT_WORDS.test(name)) lights.push([ox + occ.slot[0] + 1, oy + occ.slot[1]])
      const color = occ.rank === 0 ? pal.person : occ.rank === 1 ? pal.creature : occ.rank === 2 ? pal.item : pal.fixed
      const x = ox + occ.slot[0], y = oy + occ.slot[1]
      const fire = LIGHT_WORDS.test(name)
      const fg = fire ? ((hash(x, tick) % 3) ? pal.fire : pal.fireHi) : color
      const targeted = isHere && opts.target === occ.id
      buf.put(x, y, glyphOf(name), targeted ? pal.bg : fg, { bg: targeted ? fg : undefined, glow: occ.rank <= 1 || fire ? 0.5 : 0 })
      if (targeted) { buf.put(x - 1, y, '[', pal.labelHere); buf.put(x + 2, y, ']', pal.labelHere) }
      if (isHere) hot.push({ x: x - 1, y, w: 4, id: occ.id })
      void thing
    }
    if (overflow) buf.text(ox + IW - 3, oy + IH - 1, `+${overflow}`, pal.label)
  }

  // 你自己
  let playerCell = null
  if (here) {
    const tile = lay.tileOf(here)
    if (tile) {
      const [ox, oy] = tileOrigin(tile[0], tile[1])
      playerCell = [ox + PLAYER_SLOT[0], oy + PLAYER_SLOT[1]]
    }
  }
  const drawAt = opts.playerPos ?? playerCell
  if (drawAt) buf.put(Math.round(drawAt[0]), Math.round(drawAt[1]), '@', pal.player, { glow: 1 })

  // ---------- 真正画到 canvas 上 ----------
  const W = cols * cw, H = rows * chH
  ctx.save()
  ctx.fillStyle = pal.bg
  ctx.fillRect(0, 0, W, H)
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const cell = buf.at(x, y)
    if (cell.bg) { ctx.fillStyle = cell.bg; ctx.fillRect(x * cw, y * chH, cell.wide ? cw * 2 : cw, chH) }
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const size = Math.round(chH * 0.78)
  const fonts = {
    narrow: `${size}px "Cascadia Mono", Consolas, "DejaVu Sans Mono", "Courier New", monospace`,
    wide: `${Math.round(cw * 1.86)}px "Sarasa Mono SC", "Noto Sans Mono CJK SC", NSimSun, SimSun, "Microsoft YaHei", sans-serif`,
  }
  for (const pass of ['narrow', 'wide']) {
    ctx.font = fonts[pass]
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const cell = buf.at(x, y)
      if (!cell.ch || cell.ch === ' ' || cell.cont) continue
      if ((pass === 'wide') !== cell.wide) continue
      ctx.fillStyle = cell.fg ?? pal.label
      if (cell.glow) { ctx.shadowColor = cell.fg; ctx.shadowBlur = 8 * cell.glow } else ctx.shadowBlur = 0
      ctx.fillText(cell.ch, x * cw + (cell.wide ? cw : cw / 2), y * chH + chH / 2 + 1)
    }
  }
  ctx.shadowBlur = 0

  // 夜里：四周压暗，只剩你身边和火光
  const darkness = { night: 0.68, dusk: 0.35, dawn: 0.25, day: 0 }[phase] ?? 0
  if (darkness > 0 && drawAt) {
    const px = (drawAt[0] + 0.5) * cw, py = (drawAt[1] + 0.5) * chH
    const radius = PW * cw * (phase === 'night' ? 1.6 : 2.6)
    const grad = ctx.createRadialGradient(px, py, radius * 0.25, px, py, radius)
    grad.addColorStop(0, 'rgba(0,0,0,0)')
    grad.addColorStop(1, `rgba(2,3,8,${darkness})`)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, W, H)
    ctx.globalCompositeOperation = 'lighter'
    for (const [lx, ly] of lights) {
      const flicker = 0.85 + (hash(lx, tick + ly) % 30) / 100
      const r = PW * cw * 0.75 * flicker
      const g = ctx.createRadialGradient(lx * cw, (ly + 0.5) * chH, 0, lx * cw, (ly + 0.5) * chH, r)
      g.addColorStop(0, `rgba(255,140,50,${0.28 * darkness + 0.05})`)
      g.addColorStop(1, 'rgba(255,140,50,0)')
      ctx.fillStyle = g
      ctx.fillRect(lx * cw - r, ly * chH - r, r * 2, r * 2)
    }
    ctx.globalCompositeOperation = 'source-over'
  }
  // 扫描线：很淡，只为一点终端的味道
  ctx.fillStyle = 'rgba(0,0,0,0.18)'
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1)
  ctx.restore()

  return { hot, playerCell, palette: pal }
}
