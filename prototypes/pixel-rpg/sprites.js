// 纯 2D 像素美术图集（全 52 区域 / 87 地点 / 100 角色 / 107 物件完整版）：
// - 所有瓦片、建筑、景物、道具图标、角色行走帧与头像均按需惰性生成并持久缓存（零启动卡顿、零每帧分配）
// - 无 DOM（Node 校验环境）安全回退，可直接做离线结构校验与路径连通测试
// - 100% 向后兼容既有导出接口

const INK = '#1b181d'
const SKIN_DEF = '#ecc8a0'

function makeCanvas(w, h) {
  if (typeof document === 'undefined') {
    const data = new Uint8ClampedArray(Math.max(1, w * h * 4))
    const g = {
      fillStyle: '#000',
      strokeStyle: '#000',
      globalAlpha: 1,
      imageSmoothingEnabled: false,
      fillRect() {},
      strokeRect() {},
      drawImage() {},
      clearRect() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      closePath() {},
      arc() {},
      ellipse() {},
      fill() {},
      stroke() {},
      save() {},
      restore() {},
      getImageData: () => ({ width: w, height: h, data }),
    }
    return { c: { width: w, height: h, getContext: () => g, toDataURL: () => 'data:image/png;base64,' }, g }
  }
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  g.imageSmoothingEnabled = false
  return { c, g }
}

function hashStr(s) {
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

function rng(seed) {
  let s = (seed >>> 0) || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function shade(hex, delta) {
  if (typeof hex !== 'string' || !hex.startsWith('#') || hex.length < 7) return '#6e7278'
  const n = parseInt(hex.slice(1, 7), 16)
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)))
  const r = clamp(((n >> 16) & 255) + delta)
  const g = clamp(((n >> 8) & 255) + delta)
  const b = clamp((n & 255) + delta)
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)
}

function drawPx(w, h, fn, { outline = null } = {}) {
  const { c, g } = makeCanvas(w, h)
  const api = {
    g,
    p(x, y, col) { g.fillStyle = col; g.fillRect(x | 0, y | 0, 1, 1) },
    r(x, y, rw, rh, col) { g.fillStyle = col; g.fillRect(x | 0, y | 0, rw | 0, rh | 0) },
    hl(x, y, len, col) { g.fillStyle = col; g.fillRect(x | 0, y | 0, len | 0, 1) },
    vl(x, y, len, col) { g.fillStyle = col; g.fillRect(x | 0, y | 0, 1, len | 0) },
    ell(cx, cy, rx, ry, col) {
      g.fillStyle = col
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry
          if (dx * dx + dy * dy <= 1) g.fillRect(x, y, 1, 1)
        }
      }
    },
  }
  fn(api)
  if (outline && typeof document !== 'undefined') applyOutline(c, g, outline)
  return c
}

function applyOutline(c, g, color) {
  const { width: w, height: h } = c
  const img = g.getImageData(0, 0, w, h)
  const d = img.data
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 20
  const pts = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (solid(x, y)) continue
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) pts.push([x, y])
    }
  }
  g.fillStyle = color
  for (const [x, y] of pts) g.fillRect(x, y, 1, 1)
}

function lazyMap(builders) {
  const cache = Object.create(null)
  return new Proxy(cache, {
    get(target, prop) {
      if (typeof prop !== 'string') return target[prop]
      if (prop in target) return target[prop]
      if (Object.prototype.hasOwnProperty.call(builders, prop)) {
        target[prop] = builders[prop]()
        return target[prop]
      }
      return undefined
    },
    has(target, prop) {
      return prop in target || Object.prototype.hasOwnProperty.call(builders, prop)
    },
    ownKeys() {
      return Object.keys(builders)
    },
    getOwnPropertyDescriptor(target, prop) {
      if (Object.prototype.hasOwnProperty.call(builders, prop)) {
        return { enumerable: true, configurable: true, value: this.get(target, prop) }
      }
      return undefined
    },
  })
}

// ============================================================================
// 1. 瓦片集 (16x16，全地貌室外 + 城堡/教堂/商坊/地洞/民居室内)
// ============================================================================
export const TILE = 16
export const ANIMATED_TILES = new Set(['water', 'shallow', 'marshWater', 'waterCanal'])

export const TILE_COLORS = {
  grass: '#58714a', wild: '#3d5336', forest: '#344831',
  road: '#a18765', cobble: '#8c887e', stone: '#70737b',
  plaza: '#9d9b92', marble: '#aeb0b4',
  chapelFloor: '#686b74', forgeFloor: '#514d50',
  sand: '#bfa982', water: '#40626d', shallow: '#64858a',
  marshWater: '#2f4742', waterCanal: '#4d7882',
  pier: '#856749', boardwalk: '#6f5840', bridgeStone: '#7d7b74',
  wood: '#846446', woodDark: '#634a34', saltFloor: '#928678', hayFloor: '#8c7848',
  carpet: '#9a413e', carpetRoyal: '#8a2630', carpetBlue: '#2f4c73', doormat: '#d4af6a',
  inWallWood: '#46372a', inWallStone: '#43464f', inWallBrick: '#593a30',
  inWallCastle: '#626773', inWallPlaster: '#7d7160', inWallCave: '#3a3842',
  castleWall: '#686c76', stairStone: '#787a82', stairWood: '#7a5c3f',
  mossStone: '#5d695a', mud: '#594a3c', farmland: '#634e3a', ash: '#52504e',
  void: '#121318', marsh: '#3c5044', cave: '#383640', wall: '#4b4952',
}

function makeGrassTile(seed, base, hi, lo, accent) {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, base)
    for (let i = 0; i < 24; i++) d.p((R() * 16) | 0, (R() * 16) | 0, R() < 0.5 ? hi : lo)
    for (let k = 0; k < 3; k++) {
      const x = 2 + ((R() * 12) | 0), y = 3 + ((R() * 11) | 0)
      d.p(x, y, lo); d.p(x, y - 1, hi)
      if (R() < 0.5) d.p(x + 1, y - 1, hi)
    }
    if (accent && R() < 0.45) {
      const x = 3 + ((R() * 10) | 0), y = 3 + ((R() * 10) | 0)
      d.p(x, y, accent); d.p(x + 1, y, '#ede4c8')
    }
  })
}

function makeDirtTile(seed, base = '#9d8464') {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, base)
    const hi = shade(base, 14), lo = shade(base, -15), peb = shade(base, -28)
    for (let i = 0; i < 28; i++) d.p((R() * 16) | 0, (R() * 16) | 0, R() < 0.45 ? hi : lo)
    for (let i = 0; i < 3; i++) d.r(1 + ((R() * 13) | 0), 1 + ((R() * 13) | 0), 2, 1, peb)
  })
}

function makeMudTile(seed) {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, '#594a3c')
    for (let i = 0; i < 26; i++) d.p((R() * 16) | 0, (R() * 16) | 0, R() < 0.5 ? '#483a2e' : '#6a5848')
    if (R() < 0.7) {
      const x = 2 + ((R() * 8) | 0), y = 3 + ((R() * 8) | 0)
      d.r(x, y, 5, 3, '#3c4c50'); d.hl(x + 1, y, 3, '#6b868e')
    }
  })
}

function makeFarmlandTile(seed) {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, '#5e4936')
    for (let y = 0; y < 16; y += 4) {
      d.r(0, y, 16, 2, '#6f5842')
      d.hl(0, y, 16, '#7f664d')
      d.hl(0, y + 3, 16, '#43382d')
      if (R() < 0.5) d.hl(2 + ((R() * 8) | 0), y + 3, 4, '#4e6c74')
    }
  })
}

function makeCobbleTile(seed, base = '#89867d') {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, shade(base, -34))
    const stones = [[1, 1, 6, 6], [8, 1, 7, 6], [0, 8, 4, 7], [5, 8, 6, 7], [12, 8, 4, 7]]
    for (const [x, y, w, h] of stones) {
      const col = shade(base, ((R() * 16) | 0) - 8)
      d.r(x, y, w, h, col)
      d.hl(x, y, w, shade(col, 15))
      d.hl(x, y + h - 1, w, shade(col, -14))
    }
  })
}

function makePlazaTile(seed, base = '#9d9b92') {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, shade(base, -26))
    for (const [x, y] of [[1, 1], [9, 1], [1, 9], [9, 9]]) {
      const col = shade(base, ((R() * 10) | 0) - 5)
      d.r(x, y, 7, 7, col)
      d.hl(x, y, 7, shade(col, 14))
      d.vl(x, y, 7, shade(col, 8))
      d.hl(x, y + 6, 7, shade(col, -12))
    }
  })
}

function makeMarbleTile(seed) {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, '#878b92')
    const base = R() < 0.5 ? '#aeb1b8' : '#a5a8b0'
    d.r(1, 1, 14, 14, base)
    d.hl(1, 1, 14, '#c4c7ce')
    d.vl(1, 1, 14, '#bcc0c8')
    d.p(4 + ((R() * 6) | 0), 4 + ((R() * 6) | 0), '#8f939c')
    d.p(5 + ((R() * 6) | 0), 5 + ((R() * 6) | 0), '#979ba4')
  })
}

function makeMossStoneTile(seed) {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, '#3c433c')
    const stones = [[1, 1, 6, 6], [8, 1, 7, 6], [1, 8, 7, 7], [9, 8, 6, 7]]
    for (const [x, y, w, h] of stones) {
      const col = shade('#6d7169', ((R() * 12) | 0) - 6)
      d.r(x, y, w, h, col)
      d.hl(x, y, w, shade(col, 12))
    }
    for (let i = 0; i < 12; i++) d.p((R() * 16) | 0, (R() * 16) | 0, R() < 0.5 ? '#4c6945' : '#3a5437')
  })
}

function makeWaterTile(frame, style = 'deep') {
  const pal = {
    deep: { base: '#436570', dark: '#375660', wave: '#6c929c', foam: '#8fb4bc' },
    shallow: { base: '#688a8e', dark: '#597a7e', wave: '#95b6b8', foam: '#c6d8d6' },
    marsh: { base: '#2f4742', dark: '#233834', wave: '#4b6b5e', foam: '#7ca086' },
    canal: { base: '#48727c', dark: '#395f68', wave: '#82b0ba', foam: '#d6e8ea' },
  }[style]
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, pal.base)
    for (let y = 0; y < 16; y += 4) {
      for (let x = 0; x < 16; x += 8) {
        const ox = (x + frame * 3 + (y % 8 ? 4 : 0)) % 16
        d.hl(ox, y + 1, 4, pal.dark)
        d.hl((ox + 2) % 16, y, 3, pal.wave)
        if ((y + frame) % 3 === 0 || style === 'canal') d.p((ox + 3) % 16, y, pal.foam)
      }
    }
  })
}

function makePierTile(mossy = false) {
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, mossy ? '#3e3326' : '#5c4632')
    for (let y = 0; y < 16; y += 4) {
      const col = mossy ? (y % 8 === 0 ? '#725c42' : '#67523a') : (y % 8 === 0 ? '#8a6c4e' : '#7f6246')
      d.r(0, y, 16, 3, col)
      d.hl(0, y, 16, shade(col, 15))
      d.p(2, y + 1, '#3d2e20'); d.p(13, y + 1, '#3d2e20')
    }
    d.vl(0, 0, 16, mossy ? '#3f5238' : '#483626')
    d.vl(15, 0, 16, mossy ? '#3f5238' : '#483626')
  })
}

function makeBridgeStoneTile(seed) {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, '#575652')
    for (let y = 0; y < 16; y += 8) {
      for (let x = 0; x < 16; x += 8) {
        const c = shade('#83817a', ((R() * 12) | 0) - 6)
        d.r(x + 1, y + 1, 6, 6, c)
        d.hl(x + 1, y + 1, 6, shade(c, 16))
        d.hl(x + 1, y + 6, 6, shade(c, -14))
      }
    }
  })
}

function makeWoodFloorTile(base = '#826245', dust = null) {
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, shade(base, -28))
    for (let y = 0; y < 16; y += 4) {
      const col = y % 8 === 0 ? shade(base, 6) : base
      d.r(0, y, 16, 3, col)
      d.hl(0, y, 16, shade(col, 14))
      d.vl(y % 8 === 0 ? 6 : 12, y, 3, shade(base, -24))
    }
    if (dust) {
      for (const [x, y] of [[2, 2], [9, 5], [13, 10], [4, 13], [11, 1], [7, 11]]) d.p(x, y, dust)
    }
  })
}

function makeHayFloorTile(seed) {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, '#6e583b')
    for (let i = 0; i < 24; i++) {
      const x = (R() * 14) | 0, y = (R() * 15) | 0
      d.hl(x, y, 2 + ((R() * 3) | 0), R() < 0.5 ? '#c4a45a' : '#a88946')
    }
  })
}

function makeStairTile(base = '#787a82') {
  return drawPx(16, 16, (d) => {
    for (let y = 0; y < 16; y += 4) {
      d.r(0, y, 16, 3, shade(base, 6 - (y >> 2) * 4))
      d.hl(0, y, 16, shade(base, 20))
      d.hl(0, y + 3, 16, shade(base, -32))
    }
  })
}

function makeIndoorWallTile(tone = '#4b433c', topTone = '#2a262c', brick = false) {
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, tone)
    d.r(0, 0, 16, 4, topTone)
    d.hl(0, 4, 16, shade(tone, 18))
    if (brick) {
      for (let y = 6; y < 13; y += 3) {
        d.hl(0, y, 16, shade(tone, -18))
        for (let x = (y % 6 ? 4 : 0); x < 16; x += 8) d.vl(x, y, 3, shade(tone, -16))
      }
    }
    d.r(0, 13, 16, 3, shade(tone, -20))
    d.vl(0, 4, 12, shade(tone, -14))
    d.vl(15, 4, 12, shade(tone, -14))
  })
}

function makeCarpetTile(col = '#8c3b38', trim = '#d8b25a') {
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, col)
    d.hl(0, 1, 16, shade(col, 24)); d.hl(0, 14, 16, shade(col, 24))
    d.r(3, 4, 10, 8, shade(col, -12))
    d.r(6, 6, 4, 4, trim)
    d.r(7, 7, 2, 2, shade(col, 10))
  })
}

function makeDoorMatTile() {
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, '#6e523a')
    d.r(2, 3, 12, 10, '#b58d52')
    d.r(3, 4, 10, 8, '#d4af6a')
    d.hl(6, 7, 4, '#5a3f24'); d.hl(5, 8, 6, '#5a3f24'); d.hl(7, 9, 2, '#5a3f24')
  })
}

function makeMarshTile(seed) {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, '#3e5246')
    for (let i = 0; i < 20; i++) d.p((R() * 16) | 0, (R() * 16) | 0, R() < 0.5 ? '#31443b' : '#4e6454')
    if (R() < 0.6) {
      const x = 2 + ((R() * 9) | 0), y = 3 + ((R() * 9) | 0)
      d.r(x, y, 4, 2, '#344c4f'); d.hl(x + 1, y, 2, '#5e7e7d')
    }
  })
}

function makeCaveTile(seed, base = '#3b3942') {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, base)
    for (let i = 0; i < 26; i++) d.p((R() * 16) | 0, (R() * 16) | 0, R() < 0.5 ? shade(base, -12) : shade(base, 14))
  })
}

function makeWallTile(seed, tone = '#504e56') {
  const R = rng(seed)
  return drawPx(16, 16, (d) => {
    d.r(0, 0, 16, 16, shade(tone, -26))
    for (let row = 0; row < 4; row++) {
      const off = (row % 2) * 4
      for (let x = -4; x < 16; x += 8) {
        const bx = x + off
        const col = shade(tone, ((R() * 12) | 0) - 6)
        d.r(bx + 1, row * 4 + 1, 6, 3, col)
        d.hl(bx + 1, row * 4 + 1, 6, shade(col, 14))
      }
    }
  })
}

export const TILES = lazyMap({
  grass: () => [
    makeGrassTile(11, '#5d764e', '#6d885b', '#4d6541', null),
    makeGrassTile(22, '#5d764e', '#6c875a', '#4e6642', '#b9a66b'),
    makeGrassTile(33, '#5a734c', '#698458', '#4c6340', null),
    makeGrassTile(44, '#5e784f', '#6e895c', '#4e6742', '#d28f84'),
  ],
  wild: () => [
    makeGrassTile(51, '#445c3c', '#506a46', '#374c31', null),
    makeGrassTile(52, '#41593a', '#4d6644', '#35492f', '#89985a'),
  ],
  forest: () => [
    makeGrassTile(61, '#3a4e37', '#475e42', '#2e402c', null),
    makeGrassTile(62, '#374a34', '#445a3f', '#2b3c29', '#6e5a3e'),
  ],
  road: () => [makeDirtTile(71, '#a08766'), makeDirtTile(72, '#9a8161'), makeDirtTile(73, '#a48b6a')],
  mud: () => [makeMudTile(74), makeMudTile(75)],
  farmland: () => [makeFarmlandTile(76), makeFarmlandTile(77)],
  ash: () => [makeCaveTile(78, '#585654'), makeCaveTile(79, '#4e4c4a')],
  cobble: () => [makeCobbleTile(81, '#8d897f'), makeCobbleTile(82, '#858278')],
  stone: () => [makeCobbleTile(83, '#72747b'), makeCobbleTile(84, '#6a6c73')],
  plaza: () => [makePlazaTile(131, '#9d9b92'), makePlazaTile(132, '#95938a')],
  marble: () => [makeMarbleTile(133), makeMarbleTile(134)],
  mossStone: () => [makeMossStoneTile(135), makeMossStoneTile(136)],
  bridgeStone: () => [makeBridgeStoneTile(137), makeBridgeStoneTile(138)],
  chapelFloor: () => [makeCobbleTile(85, '#686b73'), makeCobbleTile(86, '#5f626a')],
  forgeFloor: () => [makeCobbleTile(87, '#514e50'), makeCobbleTile(88, '#474446')],
  sand: () => [makeDirtTile(91, '#bfa982'), makeDirtTile(92, '#b8a27b')],
  water: () => [makeWaterTile(0, 'deep'), makeWaterTile(1, 'deep'), makeWaterTile(2, 'deep')],
  shallow: () => [makeWaterTile(0, 'shallow'), makeWaterTile(1, 'shallow'), makeWaterTile(2, 'shallow')],
  marshWater: () => [makeWaterTile(0, 'marsh'), makeWaterTile(1, 'marsh'), makeWaterTile(2, 'marsh')],
  waterCanal: () => [makeWaterTile(0, 'canal'), makeWaterTile(1, 'canal'), makeWaterTile(2, 'canal')],
  pier: () => [makePierTile(false)],
  boardwalk: () => [makePierTile(true)],
  wood: () => [makeWoodFloorTile('#7d5e41'), makeWoodFloorTile('#76583d')],
  woodDark: () => [makeWoodFloorTile('#5c4430')],
  saltFloor: () => [makeWoodFloorTile('#7d6e5c', '#e4e0d8'), makeWoodFloorTile('#756655', '#dcd8cf')],
  hayFloor: () => [makeHayFloorTile(141), makeHayFloorTile(142)],
  stairStone: () => [makeStairTile('#787a82')],
  stairWood: () => [makeStairTile('#7a5c3f')],
  carpet: () => [makeCarpetTile('#8e3d3a', '#d8b25a')],
  carpetRoyal: () => [makeCarpetTile('#8a2630', '#f0ca68')],
  carpetBlue: () => [makeCarpetTile('#2f4c73', '#c8d6e6')],
  doormat: () => [makeDoorMatTile()],
  inWallWood: () => [makeIndoorWallTile('#5e4938', '#221d20', false)],
  inWallStone: () => [makeIndoorWallTile('#5a5d66', '#212228', true)],
  inWallBrick: () => [makeIndoorWallTile('#6e483c', '#241c1d', true)],
  inWallCastle: () => [makeIndoorWallTile('#686d7a', '#262832', true)],
  inWallPlaster: () => [makeIndoorWallTile('#8d816f', '#282320', false)],
  inWallCave: () => [makeWallTile(145, '#3d3a45')],
  castleWall: () => [makeWallTile(146, '#747986'), makeWallTile(147, '#6a6f7c')],
  void: () => [drawPx(16, 16, (d) => d.r(0, 0, 16, 16, '#14151a'))],
  marsh: () => [makeMarshTile(101), makeMarshTile(102)],
  cave: () => [makeCaveTile(111), makeCaveTile(112)],
  wall: () => [makeWallTile(121, '#58555c'), makeWallTile(122, '#4c4952')],
})

// ============================================================================
// 2. 室外建筑 (像素 3/4 俯视角，覆盖柳渡 / 银冠城 / 银冠堡 / 沼泽 / 磨坊 / 驿站等)
// ============================================================================
function makeHouseSprite({
  w, h, roofH, roofCol, roofStyle = 'thatch', wallCol = '#d5ccb6', timber = true,
  doorX = 0.5, doorW = 14, windows = [], boarded = false, bell = false, chimney = false,
  glow = false, sign = false, awning = null, archDoor = false, banner = false,
}) {
  return drawPx(w, h, (d) => {
    const wallTop = roofH
    const wallH = h - roofH - 3
    d.r(3, h - 4, w - 4, 4, 'rgba(20,18,24,0.34)')
    d.r(4, wallTop, w - 8, wallH, wallCol)
    d.r(4, wallTop, w - 8, 3, shade(wallCol, -24))
    d.r(4, wallTop + wallH - 5, w - 8, 5, shade(wallCol, -32))
    if (timber) {
      const tc = '#5e4938'
      d.r(4, wallTop, 3, wallH, tc); d.r(w - 7, wallTop, 3, wallH, tc)
      d.hl(4, wallTop + ((wallH * 0.45) | 0), w - 8, tc)
      d.r(((w * 0.28) | 0), wallTop, 2, wallH, tc); d.r(((w * 0.72) | 0), wallTop, 2, wallH, tc)
    }
    for (const [ux, uy] of windows) {
      const wx = 4 + (((w - 8) * ux) | 0), wy = wallTop + (((wallH * uy) | 0))
      d.r(wx - 5, wy - 5, 10, 11, '#3d2f25')
      d.r(wx - 4, wy - 4, 8, 9, glow ? '#f2b852' : '#536475')
      if (glow) d.r(wx - 3, wy - 3, 6, 5, '#ffe08a')
      else d.r(wx - 3, wy - 3, 2, 5, '#8ca2b5')
      d.vl(wx, wy - 4, 9, '#3d2f25'); d.hl(wx - 4, wy, 8, '#3d2f25')
      d.r(wx - 6, wy + 5, 12, 2, '#7c6248')
    }
    if (doorX != null) {
      const dx = (4 + (w - 8) * doorX - doorW / 2) | 0
      const dh = Math.min(22, wallH - 4), dy = wallTop + wallH - dh
      d.r(dx - 1, dy - 1, doorW + 2, dh + 1, '#2f231c')
      if (archDoor) d.r(dx + 1, dy - 3, doorW - 2, 3, '#3c3e46')
      d.r(dx, dy, doorW, dh, glow ? '#5a3622' : '#4a3626')
      for (let x = dx + 3; x < dx + doorW; x += 3) d.vl(x, dy, dh, '#36261a')
      if (glow) d.r(dx + 2, dy + 3, doorW - 4, dh - 4, '#d97a32')
      else d.p(dx + doorW - 3, dy + (dh >> 1), '#d9b55c')
      if (boarded) {
        for (let i = -2; i <= doorW + 1; i++) {
          d.r(dx + i, dy + 4 + ((i * 0.45) | 0), 2, 3, '#c8b282')
          d.r(dx + i, dy + dh - 7 - ((i * 0.2) | 0), 2, 3, '#bfa674')
        }
        d.p(dx, dy + 5, INK); d.p(dx + doorW - 1, dy + 10, INK)
      }
    }
    if (awning) {
      const ay = wallTop + ((wallH * 0.48) | 0)
      for (let y = ay; y < ay + 7; y++) {
        for (let x = 6; x < w - 6; x++) {
          d.p(x, y, (((x - 6) / 5) | 0) % 2 ? '#efe4cb' : awning)
        }
      }
      d.hl(6, ay + 7, w - 12, shade(awning, -32))
    }
    const rHi = shade(roofCol, 18), rLo = shade(roofCol, -22), rEdge = shade(roofCol, -38)
    for (let y = 2; y < roofH + 2; y++) {
      const t = (y - 2) / roofH
      const inset = Math.max(0, Math.round((1 - t) * 7))
      const rx = inset, rw = w - inset * 2
      d.hl(rx, y, rw, roofCol)
      if (y === 2 || y === 3) d.hl(rx, y, rw, rHi)
      if (y % 4 === 0 && y > 3) {
        d.hl(rx, y, rw, rLo)
        if (roofStyle === 'slate' || roofStyle === 'tile') {
          for (let x = rx + ((y % 8) ? 3 : 0); x < rx + rw - 2; x += 6) d.p(x, y - 1, rLo)
        } else {
          for (let x = rx + 1; x < rx + rw - 1; x += 3) d.p(x, y - 1, (x + y) % 2 ? rHi : rLo)
        }
      }
      if (y >= roofH) d.hl(rx, y, rw, rEdge)
    }
    if (chimney) {
      const cx = w - 20
      d.r(cx, 0, 9, 14, '#8d5d4d'); d.r(cx - 1, 0, 11, 3, '#4c3e3a')
      for (let y = 4; y < 14; y += 3) d.hl(cx, y, 9, '#694438')
    }
    if (bell) {
      const bx = (w >> 1) - 8
      d.r(bx, 0, 16, 18, '#959186'); d.r(bx + 3, 5, 10, 9, '#2b2a30')
      d.r(bx + 5, 8, 6, 5, '#d4a644'); d.r(bx - 1, 1, 18, 3, '#5d6873')
      d.r(bx + 7, 0, 2, 3, '#e8e0c8')
    }
    if (banner) {
      for (const bx of [12, w - 18]) {
        d.r(bx, wallTop + 5, 6, 18, '#8a2630')
        d.hl(bx, wallTop + 5, 6, '#e6be5a'); d.r(bx + 2, wallTop + 10, 2, 4, '#e6be5a')
        d.r(bx + 1, wallTop + 23, 4, 2, '#6c1b24')
      }
    }
    if (sign) {
      d.r(w - 5, wallTop + 5, 5, 2, '#4a3a2c'); d.r(w - 9, wallTop + 7, 9, 8, '#c8a86a')
      d.p(w - 7, wallTop + 10, INK); d.p(w - 5, wallTop + 11, INK); d.p(w - 3, wallTop + 10, INK)
    }
    d.r(3, wallTop, 1, wallH, INK); d.r(w - 4, wallTop, 1, wallH, INK); d.hl(3, wallTop + wallH, w - 6, INK)
  })
}

function makeCastleKeep() {
  return drawPx(148, 108, (d) => {
    d.r(4, 103, 140, 5, 'rgba(14,14,20,0.4)')
    // 主城体与两座侧塔
    d.r(24, 28, 100, 76, '#7e8490')
    d.r(8, 18, 28, 86, '#878d99'); d.r(112, 18, 28, 86, '#878d99')
    // 砌石横纹与阴影
    for (let y = 26; y < 102; y += 6) {
      d.hl(8, y, 132, '#696e7a')
      for (let x = 12 + (y % 12 ? 5 : 0); x < 136; x += 10) d.vl(x, y, 6, '#656a76')
    }
    d.r(8, 96, 132, 8, '#585c68')
    // 顶部锯齿垛口
    for (let x = 8; x < 140; x += 8) {
      const top = (x < 36 || x >= 112) ? 14 : 24
      d.r(x, top, 5, 5, '#9ea4b2'); d.hl(x, top, 5, '#bcc2d0')
    }
    // 侧塔尖顶（银青板岩）
    for (const tx of [8, 112]) {
      for (let y = 0; y < 14; y++) {
        const hw = Math.max(1, Math.round((y / 14) * 14))
        d.hl(tx + 14 - hw, y, hw * 2, y % 3 === 0 ? '#4d5d73' : '#5e7088')
      }
      d.p(tx + 14, 0, '#e6c264')
    }
    // 狭长高窗 + 暖光
    for (const [wx, wy] of [[20, 38], [20, 62], [124, 38], [124, 62], [50, 40], [96, 40]]) {
      d.r(wx - 3, wy, 6, 14, '#2a2d36')
      d.r(wx - 2, wy + 2, 4, 10, '#6a7f96')
      if (wy < 45) d.r(wx - 2, wy + 4, 4, 6, '#e0a94d')
    }
    // 中央双开大铁门与石拱
    d.r(58, 60, 32, 44, '#4e525c')
    d.r(61, 63, 26, 41, '#3d2c22')
    for (let x = 65; x < 87; x += 4) d.vl(x, 64, 40, '#2a1d16')
    d.vl(74, 63, 41, '#1b181d')
    for (const sy of [72, 84, 95]) { d.hl(61, sy, 26, '#5f636e'); d.p(65, sy, '#a6acb8'); d.p(82, sy, '#a6acb8') }
    // 王旗一对（银冠纹）
    for (const bx of [43, 98]) {
      d.r(bx, 58, 8, 26, '#8c2632')
      d.hl(bx, 58, 8, '#f0ca68'); d.r(bx + 2, 65, 4, 4, '#dfe4ec'); d.p(bx + 3, 64, '#f0ca68')
      d.r(bx + 2, 84, 4, 3, '#6b1a24')
    }
    d.vl(8, 18, 86, INK); d.vl(139, 18, 86, INK); d.hl(8, 103, 132, INK)
  })
}

function makeCityGate() {
  return drawPx(136, 92, (d) => {
    d.r(4, 87, 128, 5, 'rgba(14,14,20,0.38)')
    d.r(6, 20, 124, 68, '#81848c')
    for (let y = 24; y < 86; y += 6) {
      d.hl(6, y, 124, '#6a6d75')
      for (let x = 10 + (y % 12 ? 5 : 0); x < 126; x += 10) d.vl(x, y, 6, '#64676f')
    }
    for (let x = 6; x < 130; x += 9) {
      d.r(x, 12, 6, 8, '#989ba4'); d.hl(x, 12, 6, '#b4b8c2')
    }
    // 门楼小屋顶
    d.r(42, 6, 52, 16, '#586475'); d.hl(42, 6, 52, '#738296')
    d.r(50, 14, 36, 12, '#787b84')
    // 拱门洞 + 半提铁栅栏
    d.r(48, 44, 40, 44, '#24232a')
    d.r(45, 41, 46, 5, '#9ea1aa')
    for (let x = 52; x < 86; x += 5) d.vl(x, 45, 16, '#525660')
    d.hl(48, 51, 40, '#525660'); d.hl(48, 59, 40, '#464a54')
    // 城墙告示纸 + 两侧灯笼
    d.r(20, 56, 12, 15, '#efe5cb'); d.hl(22, 60, 8, '#5a5248'); d.hl(22, 64, 7, '#5a5248'); d.p(29, 68, '#c8452e')
    for (const lx of [39, 93]) { d.r(lx, 50, 5, 7, '#f2b852'); d.r(lx + 1, 51, 3, 5, '#fff0a8') }
    d.vl(6, 20, 68, INK); d.vl(129, 20, 68, INK); d.hl(6, 87, 124, INK)
  })
}

function makeCathedral() {
  return drawPx(124, 104, (d) => {
    d.r(4, 99, 116, 5, 'rgba(14,14,20,0.38)')
    d.r(14, 42, 96, 58, '#8d8c86')
    d.r(38, 18, 48, 82, '#9a9992')
    // 尖顶钟楼
    for (let y = 0; y < 22; y++) {
      const hw = Math.max(1, Math.round((y / 22) * 20))
      d.hl(62 - hw, y, hw * 2, y % 3 === 0 ? '#4e5d6e' : '#617185')
    }
    d.r(61, 0, 2, 5, '#e8c464')
    // 两侧屋顶
    for (let y = 26; y < 44; y++) {
      const inset = Math.round((44 - y) * 0.6)
      d.hl(12 + inset, y, 100 - inset * 2, y % 4 === 0 ? '#4c5968' : '#5e6d7e')
    }
    // 玫瑰彩窗
    d.ell(62, 48, 10, 10, '#363842')
    d.ell(62, 48, 8, 8, '#3b6ea8')
    d.ell(62, 48, 5, 5, '#c84b5a')
    d.ell(62, 48, 2.5, 2.5, '#f2cc64')
    // 侧窗与扶壁
    for (const wx of [25, 99]) {
      d.r(wx - 4, 54, 8, 18, '#343640')
      d.r(wx - 3, 56, 6, 14, '#5c84b2')
      d.r(wx - 2, 60, 4, 6, '#e6be60')
    }
    // 拱形大木门
    d.r(50, 70, 24, 30, '#3d2c20')
    d.r(48, 68, 28, 3, '#72716b')
    d.vl(62, 70, 30, '#1e181a')
    d.vl(14, 42, 58, INK); d.vl(109, 42, 58, INK); d.hl(14, 99, 96, INK)
  })
}

function makeWatermill() {
  return drawPx(96, 82, (d) => {
    const base = makeHouseSprite({
      w: 76, h: 80, roofH: 30, roofCol: '#6e7068', roofStyle: 'slate',
      wallCol: '#b6afa0', timber: true, doorX: 0.48, doorW: 14, windows: [[0.24, 0.42], [0.76, 0.42]],
    })
    d.g.drawImage(base, 0, 2)
    // 右侧大水车轮
    d.ell(80, 62, 13, 13, '#523b28')
    d.ell(80, 62, 11, 11, '#7a5a3d')
    d.ell(80, 62, 7, 7, '#3b4f56')
    d.hl(68, 62, 24, '#5a412c'); d.vl(80, 50, 24, '#5a412c')
    d.r(78, 60, 4, 4, '#a6845c')
    // 水花溅点
    for (const [x, y] of [[73, 74], [79, 76], [86, 75], [90, 70]]) d.r(x, y, 2, 2, '#c8e0e4')
  })
}

function makeWitchHut() {
  return drawPx(76, 68, (d) => {
    d.r(6, 63, 64, 4, 'rgba(14,20,16,0.4)')
    // 木桩吊脚
    for (const sx of [12, 30, 46, 60]) d.r(sx, 54, 4, 11, '#4c3b2c')
    // 歪斜墙体
    d.r(10, 30, 56, 26, '#6e6450')
    d.r(10, 30, 56, 3, '#4c4638')
    d.r(10, 30, 3, 26, '#483b2c'); d.r(63, 30, 3, 26, '#483b2c')
    // 门与门梁骨串
    d.r(31, 37, 14, 19, '#33261d')
    for (const bx of [32, 35, 38, 41, 44]) {
      d.vl(bx, 35, 4, bx % 2 ? '#e6dec8' : '#c89844')
    }
    // 幽绿微光小窗
    d.r(16, 40, 8, 8, '#2b332a'); d.r(17, 41, 6, 6, '#6cb874'); d.r(18, 42, 4, 3, '#a4e89c')
    d.r(52, 40, 8, 8, '#2b332a'); d.r(53, 41, 6, 6, '#5ca864')
    // 苔藓歪草顶
    for (let y = 6; y < 32; y++) {
      const t = (y - 6) / 26
      const inset = Math.max(0, Math.round((1 - t) * 14))
      const skew = Math.round(Math.sin(t * 2.5) * 2)
      d.hl(4 + inset + skew, y, 68 - inset * 2, y % 3 === 0 ? '#4e5f42' : '#6b6745')
    }
    // 冒绿烟的歪烟囱
    d.r(50, 2, 7, 13, '#5c524a'); d.r(51, 0, 5, 3, '#7ad682')
    d.hl(10, 55, 56, INK)
  })
}

function makeRainShrine() {
  return drawPx(86, 72, (d) => {
    d.r(4, 67, 78, 5, 'rgba(14,16,20,0.38)')
    d.r(8, 28, 70, 40, '#85857d')
    for (let y = 32; y < 66; y += 6) d.hl(8, y, 70, '#6a6b65')
    // 苔痕
    for (const [x, y] of [[12, 58], [18, 61], [66, 56], [70, 62], [22, 34]]) d.r(x, y, 5, 4, '#4e6c47')
    // 破损的左顶与塌角
    for (let y = 6; y < 30; y++) {
      const inset = Math.max(0, Math.round((30 - y) * 0.4))
      const rw = y < 18 ? 46 - inset : 78 - inset * 2
      d.hl(4 + inset, y, rw, y % 4 === 0 ? '#4b555f' : '#5e6a76')
    }
    // 塌掉的一角露出黑梁
    d.r(52, 10, 18, 12, '#2d2926')
    d.hl(50, 14, 14, '#5e4936'); d.hl(54, 20, 16, '#5e4936')
    // 敞开大门与陶灯暖晕
    d.r(35, 44, 16, 24, '#25262b')
    d.r(39, 58, 8, 8, '#c88c3e'); d.r(41, 60, 4, 4, '#ffe088')
    d.vl(8, 28, 40, INK); d.vl(77, 28, 40, INK); d.hl(8, 67, 70, INK)
  })
}

function makeKilnHouse() {
  return drawPx(92, 70, (d) => {
    d.r(4, 65, 84, 5, 'rgba(14,14,18,0.36)')
    // 砖砌圆拱灰窑
    d.ell(34, 46, 26, 20, '#8d5d4b')
    d.ell(34, 42, 22, 16, '#9c6a57')
    for (let y = 32; y < 62; y += 5) d.hl(12, y, 44, '#6d4537')
    // 窑口炭火
    d.r(24, 48, 20, 18, '#261c1a')
    d.r(27, 54, 14, 10, '#d86e24'); d.r(30, 56, 8, 6, '#ffd266')
    // 窑顶烟口
    d.r(29, 20, 10, 10, '#6a463a'); d.r(28, 18, 12, 3, '#3c3436')
    // 右侧搭的瓦坯草棚
    d.r(56, 36, 30, 29, '#6e5842')
    d.r(58, 44, 26, 21, '#3b322a')
    d.r(60, 52, 22, 12, '#8b745a')
    for (let y = 28; y < 38; y++) d.hl(52, y, 36, y % 2 ? '#9a8452' : '#857042')
    d.hl(10, 65, 76, INK)
  })
}

function makePostPavilion() {
  return drawPx(76, 60, (d) => {
    d.r(4, 55, 68, 5, 'rgba(14,16,20,0.32)')
    d.r(6, 48, 64, 8, '#858278')
    // 四根石柱
    for (const px of [12, 28, 48, 62]) d.r(px, 24, 5, 28, '#96938a')
    // 半边完整的瓦顶，半边塌落
    for (let y = 8; y < 26; y++) {
      const rw = y < 18 ? 38 : 66
      d.hl(6 + Math.max(0, 18 - y), y, Math.min(rw, 64 - Math.max(0, 18 - y)), y % 3 === 0 ? '#525d68' : '#657280')
    }
    d.r(44, 12, 20, 12, '#3d3934')
    d.hl(6, 55, 64, INK)
  })
}

function makeWatergateArch() {
  return drawPx(116, 76, (d) => {
    d.r(4, 14, 108, 60, '#787b84')
    for (let y = 18; y < 72; y += 6) d.hl(4, y, 108, '#62656e')
    for (let x = 4; x < 110; x += 9) d.r(x, 8, 6, 6, '#90949e')
    // 苔痕水门洞 + 半提铁栅
    d.r(38, 36, 40, 38, '#23323a')
    d.r(38, 62, 40, 12, '#436570')
    for (let x = 42; x < 76; x += 5) d.vl(x, 36, 18, '#4e525c')
    d.hl(38, 44, 40, '#4e525c'); d.hl(38, 52, 40, '#444852')
    for (const [x, y] of [[24, 62], [30, 66], [82, 60], [90, 65]]) d.r(x, y, 6, 5, '#4b6b45')
    d.hl(4, 73, 108, INK)
  })
}

function makeShanty() {
  return drawPx(64, 46, (d) => {
    d.r(4, 41, 56, 4, 'rgba(14,14,18,0.34)')
    d.r(8, 22, 48, 20, '#6a5b48'); d.r(24, 28, 16, 14, '#241f1c')
    for (let y = 12; y < 24; y++) d.hl(4, y, 56, y % 3 === 0 ? '#5c5448' : '#7a7060')
    // 压棚顶的石头
    d.r(14, 14, 6, 4, '#8d8c86'); d.r(44, 15, 6, 4, '#83827c')
    d.hl(8, 41, 48, INK)
  })
}

function makeSiloRuined() {
  return drawPx(54, 52, (d) => {
    d.r(4, 47, 46, 4, 'rgba(14,14,18,0.34)')
    d.r(10, 18, 34, 30, '#8d7a62')
    d.r(10, 18, 34, 5, '#6e5c48')
    d.r(22, 12, 16, 10, '#3a322c')
    d.r(21, 32, 12, 16, '#26201c')
    // 塌落土块
    d.r(6, 40, 8, 6, '#7a6954'); d.r(38, 41, 10, 5, '#766550')
    d.hl(10, 47, 34, INK)
  })
}

export const BUILDINGS = lazyMap({
  chapel: () => makeHouseSprite({ w: 84, h: 74, roofH: 30, roofCol: '#697482', roofStyle: 'slate', wallCol: '#a6a194', timber: false, doorX: 0.5, doorW: 14, windows: [[0.22, 0.45], [0.78, 0.45]], bell: true }),
  inn: () => makeHouseSprite({ w: 112, h: 74, roofH: 30, roofCol: '#a8945e', roofStyle: 'thatch', wallCol: '#dcd2bd', timber: true, doorX: 0.5, doorW: 14, windows: [[0.2, 0.42], [0.8, 0.42]], chimney: true, glow: true, sign: true }),
  forge: () => makeHouseSprite({ w: 84, h: 68, roofH: 26, roofCol: '#995744', roofStyle: 'tile', wallCol: '#c6b69d', timber: true, doorX: 0.36, doorW: 18, windows: [[0.76, 0.44]], chimney: true, glow: true }),
  liuClosed: () => makeHouseSprite({ w: 76, h: 60, roofH: 24, roofCol: '#9f8e5d', roofStyle: 'thatch', wallCol: '#d2c8b4', timber: true, doorX: 0.5, doorW: 14, windows: [[0.2, 0.45], [0.8, 0.45]], boarded: true }),
  liuDoorOpen: () => makeHouseSprite({ w: 76, h: 60, roofH: 24, roofCol: '#9f8e5d', roofStyle: 'thatch', wallCol: '#d2c8b4', timber: true, doorX: 0.5, doorW: 14, windows: [[0.2, 0.45], [0.8, 0.45]], boarded: false, glow: true }),
  genericHouse: () => makeHouseSprite({ w: 68, h: 56, roofH: 22, roofCol: '#7b6f64', roofStyle: 'slate', wallCol: '#cfc6b3', timber: true, doorX: 0.5, doorW: 12, windows: [[0.24, 0.45], [0.76, 0.45]] }),
  shelter: () => makeHouseSprite({ w: 72, h: 56, roofH: 24, roofCol: '#9a8452', roofStyle: 'thatch', wallCol: '#c4b399', timber: true, doorX: 0.5, doorW: 14, windows: [[0.22, 0.46], [0.78, 0.46]], chimney: true, glow: true }),
  shrine: () => makeHouseSprite({ w: 60, h: 54, roofH: 20, roofCol: '#5d6b78', roofStyle: 'slate', wallCol: '#a4a29c', timber: false, doorX: 0.5, doorW: 12, windows: [[0.22, 0.45], [0.78, 0.45]], bell: true }),
  // 新增全游戏标志建筑
  castleKeep: makeCastleKeep,
  cityGate: makeCityGate,
  cathedral: makeCathedral,
  goldenDeerInn: () => makeHouseSprite({ w: 116, h: 84, roofH: 32, roofCol: '#4c5c70', roofStyle: 'slate', wallCol: '#dfd6c0', timber: true, doorX: 0.5, doorW: 16, windows: [[0.18, 0.35], [0.35, 0.35], [0.65, 0.35], [0.82, 0.35]], chimney: true, glow: true, sign: true, banner: true }),
  marketShop: () => makeHouseSprite({ w: 78, h: 64, roofH: 24, roofCol: '#7a5244', roofStyle: 'tile', wallCol: '#d6ccb6', timber: true, doorX: 0.5, doorW: 14, windows: [[0.22, 0.42], [0.78, 0.42]], awning: '#446894' }),
  butcherShop: () => makeHouseSprite({ w: 78, h: 64, roofH: 24, roofCol: '#884c3e', roofStyle: 'tile', wallCol: '#cfc2ad', timber: true, doorX: 0.5, doorW: 16, windows: [[0.22, 0.44], [0.78, 0.44]], awning: '#a84238', sign: true }),
  cooperShop: () => makeHouseSprite({ w: 78, h: 64, roofH: 24, roofCol: '#6c6458', roofStyle: 'slate', wallCol: '#cabda4', timber: true, doorX: 0.45, doorW: 16, windows: [[0.76, 0.44]], glow: true }),
  pawnShop: () => makeHouseSprite({ w: 68, h: 64, roofH: 24, roofCol: '#4a4f5c', roofStyle: 'slate', wallCol: '#9d988d', timber: false, doorX: 0.5, doorW: 12, windows: [[0.25, 0.44], [0.75, 0.44]], sign: true }),
  eateryShop: () => makeHouseSprite({ w: 82, h: 64, roofH: 24, roofCol: '#945a42', roofStyle: 'tile', wallCol: '#d8cbb4', timber: true, doorX: 0.5, doorW: 16, windows: [[0.22, 0.44], [0.78, 0.44]], chimney: true, glow: true, sign: true }),
  saltWarehouse: () => makeHouseSprite({ w: 104, h: 72, roofH: 26, roofCol: '#6a6560', roofStyle: 'slate', wallCol: '#b6a892', timber: true, doorX: 0.5, doorW: 22, windows: [[0.18, 0.42], [0.82, 0.42]], archDoor: true }),
  granaryLodge: () => makeHouseSprite({ w: 108, h: 74, roofH: 28, roofCol: '#7b5842', roofStyle: 'tile', wallCol: '#d5c8b0', timber: true, doorX: 0.5, doorW: 18, windows: [[0.2, 0.42], [0.8, 0.42]], chimney: true, glow: true, sign: true }),
  watermill: makeWatermill,
  witchHut: makeWitchHut,
  rainShrine: makeRainShrine,
  postPavilion: makePostPavilion,
  postStation: () => makeHouseSprite({ w: 96, h: 68, roofH: 26, roofCol: '#646b75', roofStyle: 'slate', wallCol: '#c6bcab', timber: true, doorX: 0.5, doorW: 16, windows: [[0.2, 0.44], [0.8, 0.44]], chimney: true, glow: true }),
  kilnHouse: makeKilnHouse,
  lakeHut: () => makeHouseSprite({ w: 72, h: 58, roofH: 24, roofCol: '#565c5e', roofStyle: 'slate', wallCol: '#9d988c', timber: true, doorX: 0.5, doorW: 12, windows: [[0.24, 0.46], [0.76, 0.46]] }),
  watchShed: () => makeHouseSprite({ w: 66, h: 50, roofH: 18, roofCol: '#665b4c', roofStyle: 'thatch', wallCol: '#9c8b72', timber: true, doorX: 0.5, doorW: 12, windows: [[0.76, 0.48]], glow: true }),
  barnHut: () => makeHouseSprite({ w: 82, h: 62, roofH: 24, roofCol: '#8b774a', roofStyle: 'thatch', wallCol: '#b8a586', timber: true, doorX: 0.5, doorW: 16, windows: [[0.22, 0.45]] }),
  shanty: makeShanty,
  watergateArch: makeWatergateArch,
  siloRuined: makeSiloRuined,
  cottageBoarded: () => makeHouseSprite({ w: 68, h: 56, roofH: 22, roofCol: '#7b6f64', roofStyle: 'thatch', wallCol: '#bfb7a4', timber: true, doorX: 0.5, doorW: 12, windows: [[0.24, 0.45], [0.76, 0.45]], boarded: true }),
  castleRearWall: () => makeHouseSprite({ w: 112, h: 68, roofH: 16, roofCol: '#6d727e', roofStyle: 'slate', wallCol: '#808592', timber: false, doorX: 0.5, doorW: 14, windows: [[0.22, 0.46], [0.78, 0.46]], archDoor: true, glow: true }),
})

// ============================================================================
// 3. 室外景物 + 室内专属家具（支持动态帧 kind0 / kind1）
// ============================================================================
export const PROPS = lazyMap({
  tree: () => drawPx(28, 34, (d) => {
    d.ell(14, 30, 8, 3, 'rgba(20,18,24,0.3)')
    d.r(11, 18, 6, 12, '#5a4332'); d.r(12, 19, 2, 10, '#725640')
    d.ell(14, 14, 11, 9, '#395537'); d.ell(10, 12, 7, 6, '#4d6f44')
    d.ell(18, 13, 7, 6, '#486840'); d.ell(14, 9, 8, 6, '#628451'); d.ell(12, 7, 4, 3, '#7b9d63')
  }, { outline: INK }),

  willow: () => drawPx(32, 38, (d) => {
    d.ell(16, 34, 9, 3, 'rgba(20,18,24,0.28)')
    d.r(13, 18, 6, 15, '#594637'); d.ell(16, 12, 12, 8, '#55704a')
    d.ell(15, 9, 9, 6, '#6f8c5c'); d.ell(13, 7, 5, 3, '#8aa770')
    for (const x of [6, 9, 12, 16, 20, 23, 26]) {
      const len = 11 + ((x * 3) % 7)
      d.vl(x, 14, len, x % 2 ? '#658155' : '#7b9766'); d.p(x, 14 + len, '#8aa770')
    }
  }, { outline: INK }),

  pine: () => drawPx(24, 34, (d) => {
    d.ell(12, 31, 6, 2.5, 'rgba(20,18,24,0.3)'); d.r(10, 24, 4, 7, '#4c382a')
    for (let tier = 0; tier < 3; tier++) {
      const ty = 4 + tier * 7
      for (let i = 0; i < 9; i++) {
        const hw = 1 + ((i * (tier * 0.18 + 0.85)) | 0)
        d.hl(12 - hw, ty + i, hw * 2 + 1, i < 3 ? '#4c6b4d' : i < 6 ? '#37523a' : '#283e2c')
      }
    }
  }, { outline: INK }),

  deadTree: () => drawPx(40, 44, (d) => {
    d.ell(20, 38, 14, 4, 'rgba(18,24,20,0.34)')
    // 盘曲裸露的灰白树根
    d.r(10, 34, 20, 4, '#beb9ac'); d.r(7, 36, 6, 3, '#a6a092'); d.r(27, 36, 7, 3, '#a6a092')
    d.r(16, 16, 8, 20, '#ccc6b8'); d.vl(17, 17, 18, '#e0dacb'); d.vl(22, 17, 18, '#9c9688')
    // 枯枝伸展
    d.r(7, 11, 10, 3, '#c8c2b4'); d.r(5, 7, 3, 6, '#d8d2c4')
    d.r(23, 13, 11, 3, '#c2bcb0'); d.r(32, 8, 3, 7, '#d4cec0')
    d.r(18, 6, 4, 11, '#d2ccbe'); d.r(14, 4, 3, 4, '#e0dacb')
  }, { outline: INK }),

  sunkenShip: () => drawPx(64, 36, (d) => {
    d.ell(32, 29, 26, 6, 'rgba(18,26,24,0.4)')
    // 翘起的新木船头，后半陷进沼泥
    for (let i = 0; i < 14; i++) {
      d.r(8 + i * 3, 24 - Math.round((14 - i) * 0.6), 5, 11, i % 2 ? '#9a744e' : '#8a6642')
    }
    d.r(14, 14, 28, 5, '#b68e62')
    d.r(26, 18, 12, 9, '#231e1c') // 半陷的舱口
    d.r(39, 12, 4, 6, '#e6b852'); d.p(40, 14, '#fff0a8') // 铜皮提灯
    // 残断桅杆
    d.r(20, 4, 3, 16, '#7a5a3a')
  }, { outline: INK }),

  well: () => drawPx(28, 30, (d) => {
    d.ell(14, 26, 10, 4, 'rgba(20,18,24,0.3)')
    d.ell(14, 22, 9, 5, '#7e7b70'); d.ell(14, 20, 9, 4, '#9a968a'); d.ell(14, 20, 6, 2.5, '#2b3c46')
    d.r(5, 8, 2, 13, '#5c4634'); d.r(21, 8, 2, 13, '#5c4634')
    d.hl(6, 12, 16, '#4a3728'); d.vl(14, 12, 7, '#c9b78c')
    for (let y = 2; y <= 9; y++) { const hw = 3 + (y - 2) * 1.4; d.hl(14 - hw, y, hw * 2, y % 2 ? '#a8945e' : '#94814e') }
  }, { outline: INK }),

  wellCapped: () => drawPx(26, 22, (d) => {
    d.ell(13, 18, 10, 4, 'rgba(20,18,24,0.28)')
    d.ell(13, 14, 9, 5, '#8c8a80'); d.ell(13, 12, 9, 4, '#a6a398')
    d.ell(13, 11, 7, 3, '#96724c'); d.hl(8, 11, 10, '#6e5034')
  }, { outline: INK }),

  stall: () => drawPx(44, 30, (d) => {
    d.r(3, 25, 38, 4, 'rgba(20,18,24,0.3)')
    d.r(5, 10, 2, 16, '#584330'); d.r(37, 10, 2, 16, '#584330')
    d.r(4, 17, 36, 8, '#8a6848'); d.hl(4, 17, 36, '#a5825d')
    for (let i = 0; i < 5; i++) d.r(7 + i * 6, 15, 4, 3, i % 2 ? '#d8a638' : '#7a9e52')
    for (let y = 3; y < 12; y++) for (let x = 3; x < 41; x++) d.p(x, y, (((x - 3) / 5) | 0) % 2 ? '#efe4cb' : '#bf583a')
    d.hl(3, 12, 38, '#7a3423')
  }, { outline: INK }),

  marketStallCloth: () => drawPx(44, 30, (d) => {
    d.r(3, 25, 38, 4, 'rgba(20,18,24,0.3)')
    d.r(5, 10, 2, 16, '#584330'); d.r(37, 10, 2, 16, '#584330')
    d.r(4, 17, 36, 8, '#7a5c3e')
    d.r(7, 14, 8, 5, '#3b5ca8'); d.r(17, 14, 9, 5, '#e8e0cc'); d.r(28, 14, 8, 5, '#4b789a')
    for (let y = 3; y < 12; y++) for (let x = 3; x < 41; x++) d.p(x, y, (((x - 3) / 5) | 0) % 2 ? '#e8e0cc' : '#3b5ca8')
    d.hl(3, 12, 38, '#283d6e')
  }, { outline: INK }),

  marketStallHerb: () => drawPx(38, 22, (d) => {
    d.r(3, 5, 32, 14, '#c2aa76'); d.r(4, 6, 30, 12, '#d2ba86')
    d.r(6, 8, 6, 5, '#588a52'); d.r(14, 9, 6, 4, '#6ea05a'); d.r(22, 8, 5, 6, '#966844'); d.r(28, 9, 4, 5, '#865b3c')
  }, { outline: INK }),

  marketStallFlower: () => drawPx(36, 24, (d) => {
    d.r(4, 12, 28, 10, '#7c5d3e'); d.hl(4, 12, 28, '#9a7852')
    const cols = ['#e888a4', '#f2c864', '#efe4c8', '#d86888', '#e888a4']
    for (let i = 0; i < 5; i++) {
      d.r(7 + i * 5, 7, 4, 6, '#52804a')
      d.r(7 + i * 5, 5, 4, 4, cols[i])
      d.p(8 + i * 5, 6, '#fff0a8')
    }
  }, { outline: INK }),

  marketStallJunk: () => drawPx(40, 24, (d) => {
    d.r(4, 10, 32, 11, '#685644'); d.hl(4, 10, 32, '#826c56')
    d.r(7, 8, 6, 3, '#8c929e'); d.r(16, 7, 5, 4, '#5a4332'); d.r(24, 8, 8, 3, '#b89652')
  }, { outline: INK }),

  fountainProp: () => drawPx(40, 36, (d) => {
    d.ell(20, 29, 17, 7, 'rgba(18,18,24,0.3)')
    d.ell(20, 25, 16, 8, '#8a8980'); d.ell(20, 23, 15, 7, '#a4a298')
    d.ell(20, 23, 12, 5, '#466a74'); d.ell(20, 22, 9, 3.5, '#648e96')
    // 池底许愿铜板闪点 + 中央石柱喷水
    d.p(14, 24, '#e6b852'); d.p(25, 25, '#d4a644'); d.p(17, 26, '#e6b852')
    d.r(17, 10, 6, 13, '#96948c'); d.r(15, 8, 10, 3, '#b0aea4')
    d.vl(19, 4, 6, '#9ed0dc'); d.vl(21, 5, 6, '#c6e6ee')
    d.p(15, 14, '#9ed0dc'); d.p(25, 14, '#9ed0dc')
  }, { outline: INK }),

  // 动态火光道具（0/1 两帧）
  furnace0: () => drawPx(22, 22, (d) => {
    d.r(2, 18, 18, 3, 'rgba(20,18,24,0.3)'); d.r(3, 4, 16, 15, '#8c5d4c')
    for (let y = 6; y < 18; y += 3) d.hl(3, y, 16, '#6b4538')
    d.r(6, 9, 10, 9, '#2a1f1c'); d.r(7, 12, 8, 5, '#e67e22'); d.r(9, 13, 4, 3, '#ffd866')
  }, { outline: INK }),
  furnace1: () => drawPx(22, 22, (d) => {
    d.r(2, 18, 18, 3, 'rgba(20,18,24,0.3)'); d.r(3, 4, 16, 15, '#8c5d4c')
    for (let y = 6; y < 18; y += 3) d.hl(3, y, 16, '#6b4538')
    d.r(6, 9, 10, 9, '#2a1f1c'); d.r(7, 11, 8, 6, '#f08c28'); d.r(8, 12, 6, 4, '#ffe580'); d.p(10, 10, '#ffd866')
  }, { outline: INK }),

  hearth0: () => drawPx(30, 26, (d) => {
    d.r(2, 2, 26, 22, '#69666b'); d.r(4, 4, 22, 18, '#7d7a80')
    d.r(7, 11, 16, 11, '#231b1a'); d.r(9, 15, 12, 6, '#e07222'); d.r(12, 16, 6, 4, '#ffd866')
    d.hl(2, 8, 26, '#4c3a2b'); d.hl(2, 7, 26, '#8a6b4e')
  }, { outline: INK }),
  hearth1: () => drawPx(30, 26, (d) => {
    d.r(2, 2, 26, 22, '#69666b'); d.r(4, 4, 22, 18, '#7d7a80')
    d.r(7, 11, 16, 11, '#231b1a'); d.r(8, 14, 14, 7, '#f08826'); d.r(11, 15, 8, 5, '#ffe888'); d.p(14, 12, '#ffcf54')
    d.hl(2, 8, 26, '#4c3a2b'); d.hl(2, 7, 26, '#8a6b4e')
  }, { outline: INK }),

  torch0: () => drawPx(10, 20, (d) => {
    d.r(4, 8, 2, 10, '#4a3d34'); d.r(3, 7, 4, 2, '#6c6f78')
    d.r(3, 3, 4, 4, '#e67822'); d.r(4, 4, 2, 3, '#ffe078')
  }, { outline: INK }),
  torch1: () => drawPx(10, 20, (d) => {
    d.r(4, 8, 2, 10, '#4a3d34'); d.r(3, 7, 4, 2, '#6c6f78')
    d.r(3, 2, 4, 5, '#f48c28'); d.r(4, 3, 2, 3, '#fff098'); d.p(5, 1, '#ffd254')
  }, { outline: INK }),

  brazier0: () => drawPx(18, 22, (d) => {
    d.ell(9, 19, 6, 2, 'rgba(18,16,20,0.34)')
    d.r(5, 14, 2, 6, '#3e4048'); d.r(11, 14, 2, 6, '#3e4048')
    d.r(3, 9, 12, 6, '#4e525c'); d.hl(3, 9, 12, '#727684')
    d.r(5, 5, 8, 4, '#e67822'); d.r(7, 6, 4, 3, '#ffe078')
  }, { outline: INK }),
  brazier1: () => drawPx(18, 22, (d) => {
    d.ell(9, 19, 6, 2, 'rgba(18,16,20,0.34)')
    d.r(5, 14, 2, 6, '#3e4048'); d.r(11, 14, 2, 6, '#3e4048')
    d.r(3, 9, 12, 6, '#4e525c'); d.hl(3, 9, 12, '#727684')
    d.r(4, 4, 10, 5, '#f28c28'); d.r(6, 5, 6, 4, '#fff098'); d.p(8, 2, '#ffd860')
  }, { outline: INK }),

  campfire0: () => drawPx(20, 16, (d) => {
    d.ell(10, 11, 8, 4, '#5e5c58'); d.ell(10, 11, 6, 3, '#383430')
    d.r(6, 9, 8, 3, '#6e4c32')
    d.r(7, 5, 6, 5, '#e67822'); d.r(9, 6, 2, 3, '#ffe278')
  }, { outline: INK }),
  campfire1: () => drawPx(20, 16, (d) => {
    d.ell(10, 11, 8, 4, '#5e5c58'); d.ell(10, 11, 6, 3, '#383430')
    d.r(6, 9, 8, 3, '#6e4c32')
    d.r(6, 4, 8, 6, '#f48a26'); d.r(8, 5, 4, 4, '#fff29c'); d.p(10, 2, '#ffd254')
  }, { outline: INK }),

  cauldron0: () => drawPx(20, 20, (d) => {
    d.ell(10, 17, 7, 2.5, 'rgba(14,18,16,0.36)')
    d.ell(10, 12, 7, 6, '#34363d'); d.ell(10, 8, 6, 2.5, '#4c505a')
    d.ell(10, 8, 4.5, 1.8, '#5eb868'); d.p(8, 7, '#a8f29e')
  }, { outline: INK }),
  cauldron1: () => drawPx(20, 20, (d) => {
    d.ell(10, 17, 7, 2.5, 'rgba(14,18,16,0.36)')
    d.ell(10, 12, 7, 6, '#34363d'); d.ell(10, 8, 6, 2.5, '#4c505a')
    d.ell(10, 8, 4.5, 1.8, '#72ce78'); d.p(11, 6, '#c4ffba'); d.p(9, 4, '#92e298')
  }, { outline: INK }),

  herbFurnace0: () => drawPx(18, 18, (d) => {
    d.ell(9, 12, 6, 5, '#8e624c'); d.r(6, 11, 6, 5, '#261c1a'); d.r(7, 13, 4, 3, '#e67e22')
    d.ell(9, 7, 5, 2, '#5a504a'); d.r(7, 5, 4, 2, '#62945a')
  }, { outline: INK }),
  herbFurnace1: () => drawPx(18, 18, (d) => {
    d.ell(9, 12, 6, 5, '#8e624c'); d.r(6, 11, 6, 5, '#261c1a'); d.r(7, 12, 4, 4, '#ffb84a')
    d.ell(9, 7, 5, 2, '#5a504a'); d.r(7, 5, 4, 2, '#78aa6c'); d.p(9, 3, '#d6dcc8')
  }, { outline: INK }),

  clayLamp0: () => drawPx(12, 14, (d) => {
    d.ell(6, 10, 4, 2.5, '#966b4c'); d.r(5, 5, 2, 4, '#f2b84a'); d.p(6, 4, '#ffe888')
  }, { outline: INK }),
  clayLamp1: () => drawPx(12, 14, (d) => {
    d.ell(6, 10, 4, 2.5, '#966b4c'); d.r(5, 4, 2, 5, '#ffc856'); d.p(5, 3, '#fff6b0')
  }, { outline: INK }),

  candle0: () => drawPx(10, 16, (d) => {
    d.r(4, 7, 2, 7, '#efe6cc'); d.r(3, 13, 4, 2, '#9a8448'); d.r(4, 4, 2, 3, '#ffcf54')
  }, { outline: INK }),
  candle1: () => drawPx(10, 16, (d) => {
    d.r(4, 7, 2, 7, '#efe6cc'); d.r(3, 13, 4, 2, '#9a8448'); d.r(4, 3, 2, 4, '#ffe888')
  }, { outline: INK }),

  // 城堡 / 教堂 / 官衙室内家具
  throne: () => drawPx(22, 30, (d) => {
    d.r(4, 3, 14, 22, '#6c4d32'); d.r(6, 5, 10, 14, '#8c2832')
    d.hl(4, 3, 14, '#e6c264'); d.r(9, 2, 4, 3, '#f0d072')
    d.r(3, 16, 16, 10, '#7c5938'); d.r(5, 17, 12, 6, '#9a323c')
    d.r(3, 14, 3, 13, '#583e28'); d.r(16, 14, 3, 13, '#583e28')
  }, { outline: INK }),

  daisTable: () => drawPx(68, 22, (d) => {
    d.r(3, 16, 62, 4, 'rgba(18,16,22,0.34)')
    d.r(4, 5, 60, 12, '#624832'); d.r(4, 4, 60, 6, '#846242'); d.hl(4, 4, 60, '#9e7852')
    // 三张没有盖印的文书与铜镇（直取 a9-hall.json）
    for (const px of [14, 30, 46]) {
      d.r(px, 5, 8, 6, '#efe5cb'); d.hl(px + 1, 7, 6, '#6a6258'); d.hl(px + 1, 9, 5, '#6a6258')
    }
    d.r(33, 6, 3, 2, '#c89b44')
  }, { outline: INK }),

  stonePillar: () => drawPx(16, 38, (d) => {
    d.ell(8, 35, 6, 2.5, 'rgba(14,14,20,0.34)')
    d.r(3, 31, 10, 5, '#7e818a'); d.r(4, 5, 8, 27, '#9699a2')
    d.vl(5, 6, 25, '#b0b4be'); d.vl(10, 6, 25, '#72757e')
    d.r(2, 2, 12, 4, '#a8acb6')
  }, { outline: INK }),

  bannerRoyal: () => drawPx(14, 26, (d) => {
    d.hl(1, 2, 12, '#d8b25a'); d.r(2, 3, 10, 18, '#8a2630')
    d.r(4, 8, 6, 5, '#e2e6ee'); d.hl(5, 7, 4, '#f0ca68')
    d.r(3, 21, 8, 2, '#6c1b24'); d.r(5, 23, 4, 2, '#6c1b24')
  }, { outline: INK }),

  bannerWall: () => drawPx(14, 24, (d) => {
    d.hl(1, 2, 12, '#8a6b48'); d.r(2, 3, 10, 17, '#34527a')
    d.r(5, 8, 4, 6, '#d8b862'); d.hl(2, 18, 10, '#d8b862')
  }, { outline: INK }),

  stainedWindow: () => drawPx(18, 26, (d) => {
    d.r(2, 2, 14, 22, '#3a3d46')
    d.r(4, 4, 10, 18, '#3b6ca8')
    d.r(4, 4, 5, 9, '#b84252'); d.r(9, 13, 5, 9, '#4c8e6c')
    d.r(7, 9, 4, 6, '#f2cc64')
    d.vl(9, 4, 18, '#2b2d34'); d.hl(4, 13, 10, '#2b2d34')
  }, { outline: INK }),

  archedWindow: () => drawPx(16, 24, (d) => {
    d.r(2, 3, 12, 19, '#3e424c')
    d.r(4, 5, 8, 15, '#5c7288'); d.r(5, 6, 3, 12, '#8ba6be')
    d.vl(8, 5, 15, '#3e424c'); d.hl(4, 12, 8, '#3e424c')
  }, { outline: INK }),

  kingBed: () => drawPx(36, 34, (d) => {
    d.r(3, 2, 30, 30, '#5a3f2a')
    d.r(5, 4, 26, 9, '#ede4ce'); d.r(10, 5, 16, 6, '#f8f2e2')
    d.r(5, 13, 26, 17, '#7c2834'); d.hl(5, 13, 26, '#e6be5a'); d.hl(5, 28, 26, '#e6be5a')
    // 四柱帷帐柱头
    for (const [x, y] of [[3, 2], [30, 2], [3, 28], [30, 28]]) d.r(x, y, 3, 4, '#d8b054')
  }, { outline: INK }),

  crackedPainting: () => drawPx(24, 18, (d) => {
    d.r(2, 2, 20, 14, '#5a432e'); d.r(4, 4, 16, 10, '#c6a45c')
    // 裂开的黄地与几口井（直取 king_room）
    d.hl(5, 8, 6, '#6e5232'); d.vl(11, 6, 6, '#6e5232')
    d.r(7, 10, 3, 3, '#3c4048'); d.r(14, 7, 3, 3, '#3c4048')
  }, { outline: INK }),

  ledgerDesk: () => drawPx(28, 18, (d) => {
    d.r(2, 4, 24, 12, '#6a4d34'); d.r(2, 3, 24, 6, '#8a6646'); d.hl(2, 3, 24, '#a47d58')
    d.r(6, 4, 10, 5, '#efe5cb'); d.vl(11, 4, 5, '#6a6258')
    d.r(19, 4, 3, 3, '#2d323c'); d.vl(21, 1, 4, '#efe5cb')
  }, { outline: INK }),

  prisonBars: () => drawPx(44, 20, (d) => {
    d.r(2, 3, 40, 2, '#4a4d56'); d.r(2, 16, 40, 2, '#4a4d56')
    for (let x = 4; x < 42; x += 5) {
      d.r(x, 3, 2, 15, '#5a5e68'); d.vl(x, 3, 15, '#868b98')
    }
  }, { outline: INK }),

  archiveRack: () => drawPx(30, 26, (d) => {
    d.r(2, 2, 26, 22, '#5a432e')
    for (const sy of [5, 11, 17]) {
      d.r(4, sy, 22, 4, '#38291d')
      if (sy > 5) {
        for (let x = 5; x < 24; x += 4) d.r(x, sy, 3, 4, x % 8 ? '#cfc0a0' : '#9c8662')
      }
    }
  }, { outline: INK }),

  giantBell: () => drawPx(36, 40, (d) => {
    d.r(4, 3, 28, 4, '#5e442c'); d.r(6, 7, 3, 30, '#5e442c'); d.r(27, 7, 3, 30, '#5e442c')
    // 巨大铜钟
    d.r(13, 9, 10, 5, '#8c7238'); d.r(10, 14, 16, 10, '#a68844')
    d.r(8, 24, 20, 7, '#b8984e'); d.hl(8, 30, 20, '#6e5628')
    d.vl(15, 14, 15, '#d8ba6c')
    // 拴着钟舌的麻绳
    d.r(17, 31, 3, 3, '#5c4b24'); d.hl(18, 33, 10, '#cbb889')
  }, { outline: INK }),

  kitchenStove: () => drawPx(34, 24, (d) => {
    d.r(2, 5, 30, 17, '#7a5848'); d.r(2, 4, 30, 5, '#967260')
    d.r(6, 14, 10, 8, '#261b18'); d.r(8, 17, 6, 4, '#e67822')
    d.ell(11, 6, 6, 3, '#464850'); d.ell(23, 6, 5, 2.5, '#52545c')
    d.p(10, 2, '#e2e0d8'); d.p(12, 1, '#d2d0c8')
  }, { outline: INK }),

  copperRack: () => drawPx(26, 14, (d) => {
    d.hl(2, 3, 22, '#5a4330')
    for (let i = 0; i < 5; i++) {
      const x = 4 + i * 4
      d.vl(x, 4, 5 + (i % 3), '#c88044'); d.r(x - 1, 8 + (i % 3), 3, 3, '#e29a58')
    }
  }, { outline: INK }),

  stableStall: () => drawPx(32, 22, (d) => {
    d.r(2, 4, 28, 16, '#6e5034'); d.r(4, 6, 24, 12, '#4a3624')
    d.r(5, 11, 22, 6, '#c8a656'); d.hl(5, 11, 22, '#e0be6a')
  }, { outline: INK }),

  horse: () => drawPx(26, 22, (d) => {
    d.ell(13, 19, 9, 2.5, 'rgba(16,14,18,0.3)')
    d.r(6, 8, 13, 7, '#7a5234'); d.r(17, 5, 5, 6, '#6e482c'); d.r(20, 7, 3, 4, '#7a5234')
    d.r(4, 9, 2, 6, '#3a281c'); d.r(16, 4, 2, 4, '#3a281c')
    d.r(7, 15, 2, 5, '#5a3a24'); d.r(10, 15, 2, 5, '#5a3a24'); d.r(15, 15, 2, 5, '#5a3a24'); d.r(17, 15, 2, 5, '#5a3a24')
  }, { outline: INK }),

  lockedChest: () => drawPx(20, 16, (d) => {
    d.r(2, 4, 16, 10, '#6e4e30'); d.r(2, 3, 16, 4, '#8c6842')
    d.vl(5, 3, 11, '#4c505a'); d.vl(14, 3, 11, '#4c505a')
    d.r(8, 7, 4, 4, '#e2b852')
  }, { outline: INK }),

  cabinetLocked: () => drawPx(22, 26, (d) => {
    d.r(3, 2, 16, 22, '#624832'); d.r(5, 4, 12, 18, '#7a5a3e')
    d.vl(11, 4, 18, '#443222'); d.r(10, 12, 3, 4, '#d8b254')
  }, { outline: INK }),

  dutyBoard: () => drawPx(22, 16, (d) => {
    d.r(2, 2, 18, 12, '#6a4f36'); d.r(4, 4, 14, 8, '#ebe0c6')
    d.hl(5, 6, 10, '#5a524a'); d.hl(5, 8, 12, '#5a524a'); d.hl(5, 10, 8, '#5a524a')
  }, { outline: INK }),

  butcherBlock: () => drawPx(24, 20, (d) => {
    d.r(4, 11, 16, 7, '#7a5c3e'); d.r(3, 5, 18, 7, '#dfd5be'); d.hl(3, 5, 18, '#f0e8d4')
    d.r(13, 3, 6, 4, '#9ea6b4'); d.r(18, 5, 3, 2, '#6a482c')
  }, { outline: INK }),

  barrelStack: () => drawPx(28, 24, (d) => {
    for (const [x, y] of [[2, 11], [10, 11], [18, 11], [6, 3], [14, 3]]) {
      d.r(x, y, 8, 10, '#c8a674'); d.hl(x, y + 2, 8, '#6e727c'); d.hl(x, y + 7, 8, '#6e727c')
    }
  }, { outline: INK }),

  catNap: () => drawPx(14, 12, (d) => {
    d.ell(7, 8, 5, 3, '#c88844'); d.r(4, 5, 4, 3, '#d89852'); d.p(4, 4, '#c88844'); d.p(7, 4, '#c88844')
    d.hl(10, 9, 3, '#a66c32')
  }, { outline: INK }),

  saltBin: () => drawPx(24, 18, (d) => {
    d.r(2, 5, 20, 11, '#7a5d42'); d.r(4, 4, 16, 6, '#eae6dc'); d.hl(5, 5, 14, '#ffffff')
  }, { outline: INK }),

  saltBay: () => drawPx(28, 20, (d) => {
    d.r(2, 2, 24, 16, '#5c4632'); d.r(4, 4, 20, 12, '#3a2d22')
    d.r(5, 8, 18, 8, '#dcd6c8'); d.hl(6, 8, 16, '#f4f0e8')
  }, { outline: INK }),

  balanceScale: () => drawPx(24, 26, (d) => {
    d.r(11, 3, 2, 20, '#5a4330'); d.r(6, 21, 12, 3, '#6e523a')
    d.hl(3, 6, 18, '#9a8048')
    d.vl(4, 7, 6, '#c8b07a'); d.r(2, 13, 6, 3, '#b89448')
    d.vl(19, 7, 6, '#c8b07a'); d.r(16, 13, 6, 3, '#b89448')
  }, { outline: INK }),

  wagon: () => drawPx(46, 30, (d) => {
    d.ell(23, 26, 19, 3.5, 'rgba(18,16,22,0.34)')
    // 蓬布马车
    d.r(6, 15, 32, 9, '#6e4e34')
    d.ell(22, 12, 16, 8, '#4c4946'); d.ell(22, 10, 14, 6, '#625e58')
    d.ell(13, 24, 4.5, 4.5, '#3e2e22'); d.ell(32, 24, 4.5, 4.5, '#3e2e22')
    d.hl(38, 19, 7, '#5a412c')
  }, { outline: INK }),

  saltCart: () => drawPx(34, 22, (d) => {
    d.ell(17, 19, 14, 3, 'rgba(18,16,22,0.3)')
    d.r(4, 9, 22, 8, '#7c5d40')
    d.ell(10, 8, 5, 3, '#e4e0d4'); d.ell(19, 8, 5, 3, '#dcd8cc')
    d.ell(9, 17, 4, 4, '#443326'); d.ell(22, 17, 4, 4, '#443326')
    d.hl(26, 13, 6, '#624832')
  }, { outline: INK }),

  pawnCounter: () => drawPx(58, 24, (d) => {
    d.r(2, 10, 54, 12, '#5e4430'); d.r(2, 9, 54, 4, '#826042')
    for (let x = 6; x < 54; x += 6) d.vl(x, 2, 8, '#666b76')
    d.hl(2, 2, 54, '#4a4e58')
  }, { outline: INK }),

  eateryPot: () => drawPx(36, 20, (d) => {
    d.r(2, 6, 32, 12, '#785a40'); d.hl(2, 6, 32, '#9a7656')
    d.ell(12, 7, 6, 3.5, '#3d3f46'); d.ell(12, 7, 4, 2, '#d89c4a')
    d.r(22, 5, 4, 4, '#efe4cc'); d.r(28, 5, 4, 4, '#efe4cc')
    d.p(11, 2, '#e8e4dc'); d.p(14, 1, '#dcd8d0')
  }, { outline: INK }),

  radishRack: () => drawPx(28, 22, (d) => {
    d.r(4, 5, 2, 15, '#624934'); d.r(22, 5, 2, 15, '#624934'); d.hl(3, 7, 22, '#7a5c42')
    for (const x of [8, 12, 16, 19]) { d.vl(x, 8, 7, '#4c5838'); d.r(x, 14, 2, 3, '#d6ccb4') }
  }, { outline: INK }),

  clayJar: () => drawPx(14, 14, (d) => {
    d.ell(7, 9, 4.5, 4, '#8a5a3e'); d.r(5, 3, 4, 2, '#6e4630'); d.hl(5, 8, 4, '#ad7856')
  }, { outline: INK }),

  clothesline: () => drawPx(46, 20, (d) => {
    d.r(3, 3, 2, 15, '#5a4330'); d.r(41, 3, 2, 15, '#5a4330'); d.hl(4, 5, 38, '#cbb889')
    d.r(12, 6, 7, 8, '#96aac4'); d.r(25, 6, 8, 9, '#d4b88c')
  }, { outline: INK }),

  rainBarrel: () => drawPx(14, 16, (d) => {
    d.r(2, 3, 10, 11, '#7c5c3e'); d.ell(7, 4, 4.5, 2, '#4a707c'); d.hl(2, 7, 10, '#4c4e54'); d.hl(2, 11, 10, '#4c4e54')
  }, { outline: INK }),

  tarpWood: () => drawPx(28, 18, (d) => {
    d.r(3, 7, 22, 9, '#6a4e34'); d.r(2, 4, 24, 7, '#4a555e'); d.hl(4, 6, 14, '#6b8694')
  }, { outline: INK }),

  graveMound: () => drawPx(22, 14, (d) => {
    d.ell(11, 9, 8, 4, '#5e5344'); d.ell(11, 8, 6, 2.5, '#706352')
    d.r(10, 2, 3, 6, '#84837c')
  }, { outline: INK }),

  tombSlab: () => drawPx(18, 22, (d) => {
    d.r(4, 3, 10, 17, '#767874'); d.r(5, 4, 8, 14, '#8a8c88')
    d.hl(6, 7, 6, '#4c4e4a'); d.hl(6, 10, 5, '#4c4e4a')
  }, { outline: INK }),

  scarecrow: () => drawPx(22, 28, (d) => {
    d.r(10, 12, 2, 14, '#5a4330'); d.hl(3, 13, 16, '#5a4330')
    d.r(6, 11, 10, 9, '#3b5ca8'); d.r(3, 11, 4, 3, '#3b5ca8'); d.r(15, 11, 4, 3, '#3b5ca8')
    d.ell(11, 7, 3.5, 3.5, '#d6be86'); d.r(6, 4, 10, 2, '#b89a58')
  }, { outline: INK }),

  brokenFence: () => drawPx(32, 14, (d) => {
    d.r(4, 4, 2, 8, '#624b36'); d.r(15, 5, 2, 7, '#624b36'); d.r(26, 6, 2, 6, '#624b36')
    d.hl(3, 6, 16, '#84684c'); d.hl(14, 9, 14, '#765c42')
  }, { outline: INK }),

  quernMill: () => drawPx(32, 28, (d) => {
    d.ell(16, 19, 13, 7, '#6e5238'); d.ell(16, 17, 11, 6, '#96948c'); d.ell(16, 15, 10, 5, '#b0aea4')
    d.r(14, 3, 4, 13, '#5a412c'); d.hl(13, 9, 6, '#cbb889')
  }, { outline: INK }),

  sluiceGate: () => drawPx(44, 18, (d) => {
    for (let x = 4; x < 40; x += 6) d.r(x, 3, 3, 13, '#5a4330')
    d.r(6, 8, 32, 5, '#8e8452'); d.r(16, 6, 12, 6, '#8c8b82')
    d.hl(8, 14, 28, '#cbe2e6')
  }, { outline: INK }),

  fishWeir: () => drawPx(38, 18, (d) => {
    for (let x = 4; x < 34; x += 4) d.r(x, 4, 2, 12, '#7c6244')
    d.hl(4, 7, 30, '#a6885c'); d.hl(4, 11, 30, '#8c704a')
  }, { outline: INK }),

  mooringPost: () => drawPx(12, 18, (d) => {
    d.r(4, 4, 4, 12, '#6a503a'); d.hl(3, 7, 6, '#cbb889'); d.hl(3, 10, 6, '#b8a474')
  }, { outline: INK }),

  stoneTrough: () => drawPx(28, 16, (d) => {
    d.r(2, 4, 24, 10, '#7c7b74'); d.r(4, 6, 20, 6, '#50565c'); d.hl(5, 7, 16, '#847a58')
  }, { outline: INK }),

  ruinedPillar: () => drawPx(16, 22, (d) => {
    d.r(4, 6, 8, 14, '#88867e'); d.r(3, 17, 10, 3, '#72706a'); d.r(5, 4, 5, 3, '#9c9a92')
  }, { outline: INK }),

  livestockPen: () => drawPx(44, 14, (d) => {
    for (let x = 3; x < 42; x += 9) d.r(x, 2, 2, 10, '#624832')
    d.hl(3, 5, 39, '#88684a'); d.hl(3, 9, 39, '#7a5c40')
  }, { outline: INK }),

  pigProp: () => drawPx(16, 12, (d) => {
    d.ell(8, 7, 5, 3.5, '#d69a94'); d.r(12, 6, 2, 2, '#e6b2ac'); d.p(11, 5, INK)
    d.r(5, 10, 2, 2, '#b07872'); d.r(10, 10, 2, 2, '#b07872')
  }, { outline: INK }),

  sheepProp: () => drawPx(16, 12, (d) => {
    d.ell(8, 6, 5, 3.5, '#ebe5d4'); d.r(11, 5, 3, 3, '#4c4642')
    d.r(5, 9, 2, 2, '#4c4642'); d.r(10, 9, 2, 2, '#4c4642')
  }, { outline: INK }),

  tileStack: () => drawPx(26, 18, (d) => {
    d.r(3, 6, 20, 10, '#8d5b4a'); d.r(2, 4, 22, 6, '#c4ac78'); d.hl(2, 6, 22, '#a68e5c')
  }, { outline: INK }),

  firewoodPile: () => drawPx(24, 14, (d) => {
    for (const [x, y] of [[3, 8], [9, 8], [15, 8], [6, 4], [12, 4]]) {
      d.r(x, y, 6, 4, '#6e523a'); d.r(x + 4, y + 1, 2, 2, '#b89468')
    }
  }, { outline: INK }),

  kneelStone: () => drawPx(36, 24, (d) => {
    d.ell(18, 13, 15, 9, '#7c8084'); d.ell(18, 12, 13, 7, '#989ca0')
    // 两个蓄水的跪痕浅窝（直取 lake_flat）
    d.ell(13, 13, 3, 2, '#4e6f7c'); d.ell(22, 13, 3, 2, '#4e6f7c')
    d.p(13, 12, '#a8d2e2'); d.p(22, 12, '#a8d2e2')
  }, { outline: INK }),

  lilyPad: () => drawPx(14, 10, (d) => {
    d.ell(7, 5, 5, 3, '#4e7848'); d.p(10, 5, '#2f4742'); d.p(6, 4, '#6a965e')
  }),

  fogWisp: () => drawPx(28, 12, (d) => {
    d.ell(14, 6, 12, 4, 'rgba(186,204,198,0.22)')
    d.ell(10, 5, 7, 3, 'rgba(208,224,218,0.18)')
  }),

  boneCharm: () => drawPx(16, 14, (d) => {
    d.hl(2, 3, 12, '#8a7248')
    for (const x of [4, 7, 10, 12]) d.vl(x, 4, 6 + (x % 3), x % 2 ? '#efe6d0' : '#d49a44')
  }, { outline: INK }),

  wickerCage: () => drawPx(22, 18, (d) => {
    d.r(3, 4, 16, 12, '#9e7e4e'); d.r(5, 6, 12, 8, '#4a3d2c')
    for (let x = 6; x < 18; x += 3) d.vl(x, 4, 12, '#c2a068')
  }, { outline: INK }),

  noticeBoard: () => drawPx(24, 24, (d) => {
    d.r(4, 14, 2, 8, '#5a4330'); d.r(18, 14, 2, 8, '#5a4330')
    d.r(2, 3, 20, 13, '#6e523a'); d.r(4, 5, 7, 9, '#efe5cb'); d.r(13, 6, 6, 7, '#e2d6b8')
    d.p(9, 12, '#c8452e')
  }, { outline: INK }),

  // 原有基础景物与家具
  anvil: () => drawPx(16, 13, (d) => {
    d.r(5, 7, 6, 5, '#6a503a'); d.r(2, 4, 12, 3, '#444650'); d.r(1, 2, 14, 2, '#797d8e')
  }, { outline: INK }),
  waterTrough: () => drawPx(22, 14, (d) => {
    d.r(2, 3, 18, 9, '#6c523b'); d.r(4, 5, 14, 5, '#466c78'); d.hl(5, 6, 8, '#78a2ae')
  }, { outline: INK }),
  weaponRack: () => drawPx(24, 20, (d) => {
    d.r(3, 3, 18, 15, '#5a4330'); d.hl(3, 6, 18, '#856548'); d.hl(3, 12, 18, '#856548')
    d.vl(7, 2, 16, '#a8b0be'); d.vl(12, 3, 15, '#969ead'); d.vl(17, 2, 16, '#b8c0ce')
    d.r(6, 12, 3, 2, '#6a482c'); d.r(11, 13, 3, 2, '#6a482c'); d.r(16, 12, 3, 2, '#6a482c')
  }, { outline: INK }),
  barCounter: () => drawPx(64, 18, (d) => {
    d.r(2, 3, 60, 13, '#6e4e34'); d.r(2, 2, 60, 5, '#966d49'); d.hl(2, 2, 60, '#b0865d')
    for (let x = 8; x < 60; x += 12) d.vl(x, 7, 9, '#4c3523')
    d.r(12, 1, 3, 4, '#d8c9a8'); d.r(28, 0, 3, 5, '#4b7a52'); d.r(48, 1, 3, 4, '#d8c9a8')
  }, { outline: INK }),
  tavernTable: () => drawPx(24, 18, (d) => {
    d.ell(12, 14, 10, 4, 'rgba(18,16,20,0.3)')
    d.r(5, 10, 3, 6, '#523b28'); d.r(16, 10, 3, 6, '#523b28')
    d.ell(12, 8, 10, 5, '#8a6443'); d.ell(12, 7, 9, 4, '#a27954')
    d.r(9, 5, 3, 3, '#ded2b8'); d.p(15, 6, '#f2b852')
  }, { outline: INK }),
  altar: () => drawPx(40, 22, (d) => {
    d.r(3, 5, 34, 14, '#88857d'); d.r(2, 4, 36, 4, '#a8a49b')
    d.r(12, 5, 16, 12, '#963b3b'); d.hl(12, 15, 16, '#d9b25a')
    d.r(6, 1, 2, 4, '#f0e6cc'); d.p(6, 0, '#ffd866')
    d.r(32, 1, 2, 4, '#f0e6cc'); d.p(32, 0, '#ffd866')
  }, { outline: INK }),
  pew: () => drawPx(36, 13, (d) => {
    d.r(2, 3, 32, 8, '#694e38'); d.hl(2, 3, 32, '#86664a'); d.hl(2, 7, 32, '#4c3727')
  }, { outline: INK }),
  bed: () => drawPx(24, 28, (d) => {
    d.r(3, 2, 18, 24, '#5e4430')
    d.r(4, 4, 16, 7, '#ebe2ce')
    d.r(4, 11, 16, 13, '#a84460'); d.hl(4, 11, 16, '#c45b78')
  }, { outline: INK }),
  bookshelf: () => drawPx(28, 22, (d) => {
    d.r(2, 2, 24, 18, '#5a422e'); d.r(4, 4, 20, 5, '#3b2b1e'); d.r(4, 11, 20, 5, '#3b2b1e')
    const cols = ['#b0483c', '#3c6894', '#4e825a', '#c99c42', '#7d4c7a']
    for (let i = 0; i < 6; i++) {
      d.r(5 + i * 3, 4, 2, 5, cols[i % cols.length])
      d.r(5 + i * 3, 11, 2, 5, cols[(i + 2) % cols.length])
    }
  }, { outline: INK }),
  bush: () => drawPx(16, 13, (d) => {
    d.ell(8, 10, 6, 2.5, 'rgba(20,18,24,0.25)'); d.ell(8, 7, 6, 4.5, '#43623d')
    d.ell(6, 6, 4, 3, '#5b7c4f'); d.ell(10, 6, 3.5, 3, '#527348'); d.p(6, 5, '#d48c6a'); d.p(11, 7, '#e4d6a4')
  }, { outline: INK }),
  rock: () => drawPx(16, 12, (d) => {
    d.ell(8, 7, 6, 4, '#79766f'); d.ell(7, 5, 4, 2.5, '#9b9890'); d.hl(4, 9, 8, '#5a5852')
  }, { outline: INK }),
  reeds: () => drawPx(16, 18, (d) => {
    for (const [x, h] of [[3, 12], [6, 15], [9, 13], [12, 14]]) { d.vl(x, 17 - h, h, '#78854e'); d.r(x - 1, 17 - h, 2, 3, '#6b4e34') }
  }),
  barrel: () => drawPx(12, 14, (d) => {
    d.r(2, 2, 8, 10, '#856242'); d.hl(2, 4, 8, '#4a474c'); d.hl(2, 9, 8, '#4a474c'); d.r(3, 2, 6, 2, '#a37e58')
  }, { outline: INK }),
  crate: () => drawPx(14, 14, (d) => {
    d.r(2, 2, 10, 10, '#96744f'); d.r(3, 3, 8, 8, '#a8865e'); d.hl(2, 7, 10, '#6a4e34'); d.vl(7, 2, 10, '#6a4e34')
  }, { outline: INK }),
  bench: () => drawPx(22, 12, (d) => {
    d.r(3, 7, 2, 4, '#564130'); d.r(17, 7, 2, 4, '#564130'); d.r(2, 4, 18, 4, '#8d6c4c'); d.hl(2, 4, 18, '#a68460')
  }, { outline: INK }),
  signpost: () => drawPx(16, 20, (d) => {
    d.r(7, 3, 2, 15, '#594432'); d.r(2, 5, 12, 5, '#c8b07e'); d.hl(4, 7, 8, '#6e5236')
  }, { outline: INK }),
  rope: () => drawPx(72, 14, (d) => {
    for (const x of [3, 35, 67]) d.r(x, 2, 3, 10, '#5a4432')
    for (let x = 5; x < 68; x++) { const sag = Math.round(Math.sin(((x - 5) % 32) / 32 * Math.PI) * 3); d.r(x, 5 + sag, 1, 2, '#cbb889') }
    d.r(18, 7, 4, 4, '#c8452e'); d.r(50, 7, 4, 4, '#c8452e')
  }, { outline: INK }),
  lantern: () => drawPx(12, 20, (d) => {
    d.r(5, 6, 2, 12, '#3d393e'); d.r(3, 3, 6, 5, '#f2b852'); d.r(4, 4, 4, 3, '#fff0a8'); d.r(2, 2, 8, 2, '#2d2a2f')
  }, { outline: INK }),
})

// ============================================================================
// 4. 演出用舞台精灵 STAGE_SPRITES（供 renderer / director / cutscenes 复用）
// ============================================================================
export const STAGE_SPRITES = lazyMap({
  boat: () => drawPx(40, 22, (d) => {
    d.ell(20, 14, 17, 6, '#5c422e'); d.ell(20, 12, 15, 5, '#7c5c40'); d.ell(20, 12, 12, 3, '#4e3928')
    d.r(13, 9, 3, 6, '#967452'); d.r(24, 9, 3, 6, '#967452'); d.hl(8, 16, 24, '#b84832')
  }, { outline: INK }),
  campfire0: () => PROPS.campfire0,
  campfire1: () => PROPS.campfire1,
  lightning: () => drawPx(16, 24, (d) => {
    d.r(8, 1, 4, 5, '#fff6b8'); d.r(5, 6, 7, 4, '#ffe680'); d.r(7, 10, 5, 5, '#fff6b8'); d.r(4, 15, 5, 4, '#ffe066'); d.r(3, 19, 3, 4, '#fff6b8')
  }, { outline: '#7a6830' }),
  sparkle: () => drawPx(12, 12, (d) => {
    d.vl(5, 1, 10, '#fff2a6'); d.hl(1, 5, 10, '#fff2a6'); d.r(4, 4, 3, 3, '#ffffff')
  }),
  lock: () => drawPx(16, 16, (d) => {
    d.r(5, 3, 6, 5, '#9ea4b2'); d.r(6, 4, 4, 4, '#1b181d')
    d.r(3, 7, 10, 7, '#c89b44'); d.r(7, 9, 2, 3, '#241e1c')
  }, { outline: INK }),
  chain: () => drawPx(16, 16, (d) => {
    d.r(3, 3, 5, 5, '#7c8290'); d.r(4, 4, 3, 3, '#1b181d')
    d.r(6, 6, 5, 5, '#989eae'); d.r(7, 7, 3, 3, '#1b181d')
    d.r(9, 9, 5, 5, '#7c8290'); d.r(10, 10, 3, 3, '#1b181d')
  }, { outline: INK }),
  crown: () => drawPx(16, 16, (d) => {
    d.r(2, 9, 12, 4, '#d8dce4'); d.r(2, 5, 2, 5, '#e8ecf4'); d.r(7, 4, 2, 6, '#ffffff'); d.r(12, 5, 2, 5, '#e8ecf4')
    d.p(4, 10, '#c8452e'); d.p(8, 10, '#4682b8'); d.p(11, 10, '#c8452e')
  }, { outline: INK }),
  seal: () => drawPx(16, 16, (d) => {
    d.ell(8, 8, 5.5, 5.5, '#a82e2e'); d.ell(8, 8, 3.5, 3.5, '#c8423e'); d.r(7, 6, 2, 4, '#f0ca68')
  }, { outline: INK }),
  scroll: () => drawPx(16, 16, (d) => {
    d.r(3, 3, 10, 10, '#efe5cb'); d.r(2, 2, 12, 2, '#c89c52'); d.r(2, 12, 12, 2, '#c89c52')
    d.hl(5, 6, 6, '#5c524a'); d.hl(5, 9, 5, '#5c524a')
  }, { outline: INK }),
  coin: () => drawPx(12, 12, (d) => {
    d.ell(6, 6, 4.5, 4.5, '#d8a642'); d.ell(6, 6, 3, 3, '#f2cc64'); d.r(5, 5, 2, 2, '#9a6e24')
  }, { outline: INK }),
  heart: () => drawPx(12, 12, (d) => {
    d.r(2, 3, 3, 3, '#d64650'); d.r(7, 3, 3, 3, '#d64650'); d.r(2, 5, 8, 3, '#d64650'); d.r(4, 8, 4, 2, '#b8323c'); d.r(5, 10, 2, 1, '#b8323c')
  }, { outline: INK }),
  skull: () => drawPx(14, 14, (d) => {
    d.ell(7, 6, 4.5, 4, '#e6e0d2'); d.r(5, 9, 4, 3, '#d4cec0')
    d.r(4, 5, 2, 2, INK); d.r(8, 5, 2, 2, INK); d.p(7, 8, INK)
  }, { outline: INK }),
  clueBulb: () => drawPx(16, 16, (d) => {
    d.ell(8, 6, 4, 4, '#ffe478'); d.ell(8, 5, 2.5, 2.5, '#fff8c8')
    d.r(6, 10, 4, 3, '#9a8448'); d.p(8, 1, '#ffe478'); d.p(2, 5, '#ffe478'); d.p(14, 5, '#ffe478')
  }, { outline: INK }),
})

// ============================================================================
// 5. 交互物件 + 全套背包专属 16x16 像素图标（严格惰性 + 全量记忆缓存）
// ============================================================================
const ITEM_BUILDERS = {
  'item:notice': () => drawPx(16, 22, (d) => {
    d.ell(8, 19, 6, 2.5, 'rgba(20,18,24,0.3)'); d.r(3, 4, 10, 15, '#8c897e'); d.r(4, 3, 8, 2, '#a3a095')
    d.r(5, 7, 6, 8, '#efe5cb'); d.hl(6, 9, 4, '#6e655b'); d.hl(6, 11, 3, '#6e655b'); d.p(9, 13, '#c8452e')
  }, { outline: INK }),
  'item:flagpole': () => drawPx(16, 38, (d) => {
    d.ell(8, 34, 6, 2.5, 'rgba(20,18,24,0.28)')
    d.r(4, 31, 3, 3, '#88857c'); d.r(9, 32, 3, 2, '#78756c'); d.r(6, 33, 4, 2, '#9a968c')
    d.r(7, 3, 2, 30, '#6e5842'); d.vl(8, 4, 28, '#8a7054'); d.r(6, 2, 4, 2, '#d6aa46'); d.vl(9, 6, 16, '#cfc09b')
  }, { outline: INK }),
  'item:boat': () => STAGE_SPRITES.boat,
  'item:oar': () => drawPx(22, 10, (d) => {
    d.r(2, 4, 12, 2, '#a48256'); d.r(13, 2, 7, 6, '#b89464'); d.vl(16, 2, 6, '#5a422c')
  }, { outline: INK }),
  'item:old_zhou_cart': () => drawPx(34, 22, (d) => {
    d.ell(17, 19, 14, 3, 'rgba(20,18,24,0.28)'); d.r(4, 8, 22, 8, '#876443'); d.hl(4, 8, 22, '#a37e58')
    d.ell(10, 7, 5, 3, '#cbb582'); d.ell(19, 7, 5, 3, '#bfa672')
    d.ell(9, 16, 4, 4, '#4c3a2b'); d.ell(22, 16, 4, 4, '#4c3a2b'); d.hl(26, 12, 6, '#6e5238')
  }, { outline: INK }),
  'item:cart': () => PROPS.saltCart,
  'item:salt_carts': () => PROPS.saltCart,
  'item:ash_heap': () => drawPx(18, 12, (d) => {
    d.ell(9, 8, 7, 3.5, '#686560'); d.ell(9, 6, 5, 2.5, '#85827c')
    d.p(7, 6, '#e05832'); d.p(11, 7, '#f09038'); d.p(9, 5, '#42403c')
  }, { outline: INK }),
  'item:door': () => drawPx(16, 20, (d) => {
    d.r(2, 2, 12, 16, '#664a32'); d.r(3, 3, 10, 14, '#7d5c3e')
    d.r(1, 6, 14, 3, '#c8b282'); d.r(1, 12, 14, 3, '#bfa674')
  }, { outline: INK }),
  'item:letter_half': () => drawPx(14, 14, (d) => {
    d.r(3, 2, 8, 10, '#efe5cb'); d.hl(4, 4, 6, '#5c524a'); d.hl(4, 6, 5, '#5c524a'); d.hl(4, 8, 4, '#5c524a'); d.p(9, 10, '#c8452e')
  }, { outline: INK }),
  'item:mothers_bundle': () => drawPx(14, 14, (d) => {
    d.ell(7, 9, 5, 4, '#3b5ca8'); d.r(5, 3, 4, 3, '#4c70bd')
    d.p(5, 8, '#efe2c4'); d.p(9, 9, '#efe2c4'); d.p(7, 11, '#efe2c4')
  }, { outline: INK }),
  'item:travel_pack': () => drawPx(16, 16, (d) => {
    d.r(3, 5, 10, 8, '#b58d52'); d.r(4, 6, 8, 6, '#cfa564')
    d.hl(3, 9, 10, '#6e4c2c'); d.vl(8, 5, 8, '#6e4c2c'); d.r(7, 8, 2, 2, '#f0d882')
  }, { outline: INK }),
  'item:road_stele': () => drawPx(16, 22, (d) => {
    d.ell(8, 19, 6, 2.5, 'rgba(20,18,24,0.3)'); d.r(4, 4, 8, 15, '#7e8078'); d.r(5, 3, 6, 2, '#969890')
    d.hl(6, 8, 4, '#4e524a'); d.hl(6, 11, 4, '#4e524a'); d.r(4, 14, 3, 3, '#526e45')
  }, { outline: INK }),
  'item:boundary_stone': () => drawPx(18, 24, (d) => {
    d.ell(9, 21, 6, 2.5, 'rgba(20,18,24,0.3)'); d.r(4, 3, 10, 17, '#727a7e'); d.r(5, 2, 8, 2, '#8e969a')
    d.hl(6, 7, 6, '#3e4648'); d.hl(6, 11, 6, '#3e4648'); d.r(4, 16, 4, 3, '#4c6a42')
  }, { outline: INK }),
  'item:herb_stall': () => PROPS.marketStallHerb,
  'item:morga_bones': () => PROPS.boneCharm,
  'item:wreck_hold': () => drawPx(22, 16, (d) => {
    d.r(2, 4, 18, 10, '#7c5c3e'); d.r(5, 6, 12, 6, '#1f262a'); d.r(15, 2, 3, 5, '#e6b852')
  }, { outline: INK }),
  'item:weir': () => PROPS.fishWeir,
  'item:shrine_lamp': () => PROPS.clayLamp0,
  'item:shrine_slab': () => PROPS.tombSlab,
  'item:shrine_trough': () => PROPS.stoneTrough,
  'item:horse_trough': () => PROPS.stoneTrough,
  'item:tt_quern': () => PROPS.quernMill,
  'item:tt_headgate': () => PROPS.sluiceGate,
  'item:tow_post': () => PROPS.mooringPost,
  'item:kiln_stack': () => PROPS.tileStack,
  'item:kiln_wood': () => PROPS.firewoodPile,
  'item:reed_smoke': () => PROPS.campfire0,
  'item:scale': () => PROPS.balanceScale,
  'item:pig': () => PROPS.pigProp,
  'item:barrels': () => PROPS.barrelStack,
  'item:cage': () => PROPS.wickerCage,
  'item:cages': () => PROPS.wickerCage,
  'item:fountain': () => PROPS.fountainProp,
  'item:grave': () => PROPS.graveMound,
  'item:slab': () => PROPS.tombSlab,
  'item:count_stone': () => drawPx(16, 18, (d) => {
    d.r(4, 3, 8, 13, '#84837c'); d.hl(5, 6, 6, '#383632'); d.hl(5, 9, 6, '#383632'); d.hl(5, 12, 6, '#383632')
  }, { outline: INK }),
  'item:blanket': () => drawPx(16, 12, (d) => {
    d.r(2, 4, 12, 6, '#7a5a4e'); d.hl(3, 5, 10, '#967264'); d.vl(5, 4, 6, '#c8b282'); d.vl(11, 4, 6, '#c8b282')
  }, { outline: INK }),
  'item:lake_shore_stones': () => drawPx(22, 12, (d) => {
    for (const x of [3, 8, 13, 17]) d.ell(x, 7, 2.5, 2, '#8d9092')
  }, { outline: INK }),
  'item:dog_pad': () => drawPx(16, 10, (d) => {
    d.r(2, 3, 12, 5, '#b89e64'); d.hl(3, 5, 10, '#9a804a')
  }, { outline: INK }),
  'item:royal_banner': () => drawPx(18, 12, (d) => {
    d.r(2, 4, 14, 5, '#8c2632'); d.hl(3, 6, 12, '#e8c464'); d.vl(4, 3, 7, '#6c1a24')
  }, { outline: INK }),
  'item:yard_pitchfork': () => drawPx(14, 22, (d) => {
    d.vl(7, 8, 13, '#7a5c3e'); d.hl(4, 7, 7, '#7e8494'); d.vl(4, 2, 6, '#a4acb8'); d.vl(7, 2, 6, '#a4acb8'); d.vl(10, 2, 6, '#a4acb8')
  }, { outline: INK }),
  'item:ring': () => drawPx(16, 16, (d) => {
    d.ell(8, 9, 4.5, 4, '#d8dce6'); d.ell(8, 9, 2.5, 2, '#1b181d'); d.r(7, 4, 2, 2, '#f0f4fc')
  }, { outline: INK }),
  'item:barrow_whistle': () => drawPx(16, 16, (d) => {
    d.r(3, 6, 10, 4, '#ebe4d2'); d.hl(4, 7, 8, '#ffffff'); d.r(6, 7, 2, 2, '#2a262c'); d.r(10, 7, 2, 2, '#2a262c')
  }, { outline: INK }),
  'item:relay_token': () => drawPx(16, 16, (d) => {
    d.r(4, 2, 8, 12, '#d8a642'); d.r(5, 3, 6, 10, '#f0c864'); d.r(7, 5, 2, 5, '#7a521e'); d.p(8, 3, '#26201c')
  }, { outline: INK }),
  'item:bell_oil_can': () => drawPx(16, 16, (d) => {
    d.ell(7, 10, 4, 4, '#b8883c'); d.r(6, 5, 2, 3, '#d4a652'); d.hl(10, 7, 4, '#c89a48'); d.p(14, 6, '#e6be68')
  }, { outline: INK }),
  'item:seed_sack': () => drawPx(16, 16, (d) => {
    d.ell(8, 10, 5, 4.5, '#c8b07c'); d.r(6, 3, 4, 3, '#b89e68'); d.hl(5, 6, 6, '#7a5a32')
  }, { outline: INK }),
  'item:hairband': () => drawPx(16, 16, (d) => {
    d.r(3, 6, 10, 3, '#4674a8'); d.r(10, 9, 3, 4, '#5a8ac0'); d.p(5, 7, '#a8d4f0')
  }, { outline: INK }),
  'item:shop_scale': () => drawPx(16, 16, (d) => {
    d.vl(8, 3, 10, '#c89e48'); d.hl(3, 5, 10, '#d8b25a')
    d.r(2, 9, 4, 2, '#e6c268'); d.r(10, 9, 4, 2, '#e6c268'); d.hl(5, 13, 6, '#967234')
  }, { outline: INK }),
}

const BAG_ICON_BUILDERS = {
  key: () => drawPx(16, 16, (d) => {
    d.ell(5, 6, 3, 3, '#e2b852'); d.p(5, 6, '#1b181d')
    d.r(8, 5, 6, 2, '#d4a644'); d.r(11, 7, 1, 2, '#d4a644'); d.r(13, 7, 1, 3, '#e2b852')
  }, { outline: INK }),
  lamp: () => drawPx(16, 16, (d) => {
    d.r(6, 2, 4, 2, '#9a7a3e'); d.r(4, 4, 8, 8, '#f0b84a'); d.r(6, 5, 4, 6, '#fff2a6')
    d.r(4, 12, 8, 2, '#7d5f30'); d.vl(4, 4, 8, '#7d5f30'); d.vl(11, 4, 8, '#7d5f30')
  }, { outline: INK }),
  purse: () => drawPx(16, 16, (d) => {
    d.r(6, 3, 4, 2, '#b08642'); d.ell(8, 10, 5, 4, '#9a6e38'); d.hl(5, 5, 6, '#e6b85c'); d.p(8, 9, '#ffd866')
  }, { outline: INK }),
  ring: () => drawPx(16, 16, (d) => {
    d.ell(8, 9, 4.5, 4, '#e6b85c'); d.ell(8, 9, 2.5, 2, '#1b181d'); d.r(7, 4, 2, 2, '#88d8f0')
  }, { outline: INK }),
  seal: () => STAGE_SPRITES.seal,
  warrant: () => drawPx(16, 16, (d) => {
    d.r(3, 2, 10, 12, '#efe5cb'); d.hl(5, 4, 6, '#5c524a'); d.hl(5, 6, 6, '#5c524a'); d.hl(5, 8, 4, '#5c524a')
    d.ell(10, 11, 2.2, 2.2, '#b8322e')
  }, { outline: INK }),
  whistle: () => ITEM_BUILDERS['item:barrow_whistle'](),
  badge: () => ITEM_BUILDERS['item:relay_token'](),
  weapon: () => drawPx(16, 16, (d) => {
    for (let i = 0; i < 8; i++) d.r(4 + i, 10 - i, 2, 2, '#b8c2d0')
    d.r(2, 10, 4, 4, '#6e4c2e'); d.r(4, 8, 4, 2, '#d8b25a')
  }, { outline: INK }),
  cloak: () => drawPx(16, 16, (d) => {
    d.r(4, 3, 8, 3, '#46586e'); d.r(3, 6, 10, 8, '#38485c'); d.hl(5, 5, 6, '#d8b25a')
  }, { outline: INK }),
  shoe: () => drawPx(16, 16, (d) => {
    d.r(4, 4, 5, 7, '#6e4e34'); d.r(4, 9, 9, 4, '#5a3e28'); d.hl(4, 12, 9, '#32241c')
  }, { outline: INK }),
  pelt: () => drawPx(16, 16, (d) => {
    d.r(4, 3, 8, 10, '#6e6a68'); d.r(2, 4, 3, 4, '#5a5654'); d.r(11, 4, 3, 4, '#5a5654'); d.r(5, 5, 6, 6, '#8c8886')
  }, { outline: INK }),
  needle: () => drawPx(16, 16, (d) => {
    for (let i = 0; i < 10; i++) d.p(3 + i, 12 - i, '#d8a648')
    d.p(12, 3, '#fff0a8'); d.p(13, 2, '#d8a648')
  }, { outline: INK }),
  flour: () => ITEM_BUILDERS['item:seed_sack'](),
  chain: () => STAGE_SPRITES.chain,
  tooth: () => drawPx(16, 16, (d) => {
    d.r(5, 3, 6, 4, '#efe8d8'); d.r(6, 7, 4, 4, '#dfd6c2'); d.r(7, 11, 2, 2, '#c8bea8')
  }, { outline: INK }),
  wine: () => drawPx(16, 16, (d) => {
    d.r(6, 2, 4, 3, '#7a5838'); d.ell(8, 10, 4.5, 4.5, '#527c56'); d.r(6, 8, 4, 3, '#ebe0c4')
  }, { outline: INK }),
  bread: () => drawPx(16, 16, (d) => {
    d.ell(8, 9, 5.5, 3.8, '#c68c48'); d.ell(8, 7, 4.5, 2, '#e2b068'); d.hl(5, 7, 2, '#9a662e'); d.hl(9, 7, 2, '#9a662e')
  }, { outline: INK }),
  herb: () => drawPx(16, 16, (d) => {
    d.r(5, 9, 6, 4, '#c4a878'); d.hl(5, 9, 6, '#8a4834')
    d.ell(6, 6, 2.5, 3, '#589456'); d.ell(10, 6, 2.5, 3, '#6eb064'); d.p(8, 4, '#e8e2a6')
  }, { outline: INK }),
  rope: () => drawPx(16, 16, (d) => {
    d.ell(8, 8, 5, 5, '#c8b282'); d.ell(8, 8, 2.5, 2.5, '#1b181d'); d.hl(4, 12, 8, '#a69062')
  }, { outline: INK }),
  bone: () => drawPx(16, 16, (d) => {
    d.r(5, 7, 6, 2, '#ebe4d2'); d.r(3, 5, 3, 3, '#f4efe2'); d.r(3, 8, 3, 3, '#dfd6c2')
    d.r(10, 5, 3, 3, '#f4efe2'); d.r(10, 8, 3, 3, '#dfd6c2')
  }, { outline: INK }),
  cloth: () => drawPx(16, 16, (d) => {
    d.ell(8, 9, 5.5, 4.5, '#466ca8'); d.r(6, 3, 4, 3, '#5882c2'); d.hl(4, 9, 8, '#e8d8a8')
  }, { outline: INK }),
  flower: () => drawPx(16, 16, (d) => {
    d.vl(8, 8, 6, '#568c52'); d.p(6, 11, '#568c52'); d.p(10, 10, '#568c52')
    d.ell(8, 6, 3.5, 3, '#e888a4'); d.r(7, 5, 2, 2, '#ffe078')
  }, { outline: INK }),
  paper: () => drawPx(16, 16, (d) => {
    d.r(3, 2, 10, 12, '#efe5cb'); d.hl(5, 5, 6, '#62584e'); d.hl(5, 7, 5, '#62584e'); d.hl(5, 9, 6, '#62584e'); d.r(9, 10, 2, 2, '#c8452e')
  }, { outline: INK }),
  book: () => drawPx(16, 16, (d) => {
    d.r(3, 2, 10, 12, '#2f6a74'); d.r(4, 3, 8, 10, '#3e808c'); d.vl(4, 2, 12, '#1f4950')
    d.r(6, 5, 5, 2, '#e6c264'); d.hl(4, 12, 9, '#ebe2ce')
  }, { outline: INK }),
  iron: () => drawPx(16, 16, (d) => {
    d.ell(8, 8, 5, 5, '#7e8494'); d.ell(8, 8, 3, 3, '#1b181d'); d.hl(5, 4, 6, '#b0b8c8')
  }, { outline: INK }),
  jar: () => drawPx(16, 16, (d) => {
    d.r(5, 3, 6, 2, '#a84438'); d.ell(8, 10, 4.5, 4.5, '#966844'); d.hl(5, 9, 6, '#c89a64')
  }, { outline: INK }),
  stone: () => drawPx(14, 14, (d) => {
    d.ell(7, 8, 5, 4, '#8d8b84'); d.hl(5, 7, 4, '#d8b658'); d.p(7, 6, '#f4e4a4')
  }, { outline: INK }),
  box: () => drawPx(16, 16, (d) => {
    d.r(3, 4, 10, 9, '#b58e4c'); d.r(4, 5, 8, 7, '#cfa65c'); d.hl(3, 8, 10, '#6e522c'); d.r(7, 7, 2, 3, '#f4e4a4')
  }, { outline: INK }),
}

const BAG_ICONS = lazyMap(BAG_ICON_BUILDERS)
const itemSpriteCache = new Map()

export function itemSprite(id) {
  const key = String(id || '')
  if (itemSpriteCache.has(key)) return itemSpriteCache.get(key)
  let sp
  if (Object.prototype.hasOwnProperty.call(ITEM_BUILDERS, key)) {
    sp = ITEM_BUILDERS[key]()
  } else {
    const s = key.toLowerCase()
    if (/key/.test(s)) sp = BAG_ICONS.key
    else if (/lamp|lantern|candle/.test(s)) sp = BAG_ICONS.lamp
    else if (/purse|coin|gold|silver|money/.test(s)) sp = BAG_ICONS.purse
    else if (/whistle/.test(s)) sp = BAG_ICONS.whistle
    else if (/token|badge/.test(s)) sp = BAG_ICONS.badge
    else if (/seal/.test(s)) sp = BAG_ICONS.seal
    else if (/ring/.test(s)) sp = BAG_ICONS.ring
    else if (/warrant|petition|permit/.test(s)) sp = BAG_ICONS.warrant
    else if (/wine|flask|bottle|ale/.test(s)) sp = BAG_ICONS.wine
    else if (/bread|food|cake|meat|beans|lamb/.test(s)) sp = BAG_ICONS.bread
    else if (/flour|seed|grain/.test(s)) sp = BAG_ICONS.flour
    else if (/herb|med|drug|tea|salt/.test(s)) sp = BAG_ICONS.herb
    else if (/chain/.test(s)) sp = BAG_ICONS.chain
    else if (/rope|line|cord/.test(s)) sp = BAG_ICONS.rope
    else if (/tooth|scale_beast|beast/.test(s)) sp = BAG_ICONS.tooth
    else if (/bone|chip|skull/.test(s)) sp = BAG_ICONS.bone
    else if (/cloak|cape/.test(s)) sp = BAG_ICONS.cloak
    else if (/shoe|boot/.test(s)) sp = BAG_ICONS.shoe
    else if (/pelt/.test(s)) sp = BAG_ICONS.pelt
    else if (/needle|pin/.test(s)) sp = BAG_ICONS.needle
    else if (/bundle|parcel|cloth|blanket|banner/.test(s)) sp = BAG_ICONS.cloth
    else if (/flower|petal/.test(s)) sp = BAG_ICONS.flower
    else if (/ledger|book|roll/.test(s)) sp = BAG_ICONS.book
    else if (/note|letter|paper|map|page/.test(s)) sp = BAG_ICONS.paper
    else if (/blade|knife|sword|fork|plane/.test(s)) sp = BAG_ICONS.weapon
    else if (/iron|hoop|nail|bailer/.test(s)) sp = BAG_ICONS.iron
    else if (/jar|pot|bowl|oil|can/.test(s)) sp = BAG_ICONS.jar
    else if (/oar|log|wood|stick|plank/.test(s)) sp = itemSprite('item:oar')
    else if (/stone|crack|print|mark|slab|stele|words|bay/.test(s)) sp = BAG_ICONS.stone
    else sp = BAG_ICONS.box
  }
  itemSpriteCache.set(key, sp)
  return sp
}

// 像素骰子 1~6 点精灵（供舞台掷骰演出）
export const DICE_SPRITES = [1, 2, 3, 4, 5, 6].map((val) => drawPx(16, 16, (d) => {
  d.r(2, 2, 12, 12, '#efe5cb')
  d.hl(2, 2, 12, '#fff9ea')
  d.hl(2, 13, 12, '#c8baa0'); d.vl(13, 2, 12, '#c8baa0')
  const pips = {
    1: [[7, 7]],
    2: [[4, 4], [10, 10]],
    3: [[4, 4], [7, 7], [10, 10]],
    4: [[4, 4], [10, 4], [4, 10], [10, 10]],
    5: [[4, 4], [10, 4], [7, 7], [4, 10], [10, 10]],
    6: [[4, 4], [10, 4], [4, 7], [10, 7], [4, 10], [10, 10]],
  }[val]
  for (const [px, py] of pips) d.r(px, py, 2, 2, val === 1 ? '#c8452e' : '#262228')
}, { outline: INK }))

// ============================================================================
// 6. 全 100 角色外形表 + 特色生灵精灵（巨魔/巨蛙/狼群/鬼兵/黄狗/人群）+ 16x16 头像
// ============================================================================
export const LOOKS = {
  // 主角与新手官道
  player: { body: '#c8452e', trim: '#e6b143', hat: 'hood', hatColor: '#c8452e', hair: '#38241e', legs: '#3b3746', pack: '#3c5478' },
  'char:porter': { body: '#6b5b44', trim: '#c9a66b', hat: 'straw', beard: '#8c8070', legs: '#3c3a44', pack: '#7d5a38' },

  // 柳渡及周边
  'char:grimm': { body: '#d8a325', trim: '#7a5a20', hat: 'sou', hatColor: '#c8941e', beard: '#7a6a5a', legs: '#3e4a5a', wide: true },
  'char:alma': { body: '#5a4a44', apron: '#a8774a', hat: 'kerchief', hatColor: '#c8452e', hair: '#3a2420', legs: '#3a3438' },
  'char:woman': { body: '#3b5ca8', robe: true, trim: '#e8d8a8', hair: '#2a2024', long: true, scarf: '#e8d8a8' },
  'char:tidy': { body: '#e8b830', robe: true, kid: true, scarf: '#c8452e', hair: '#5a3424', bun: true },
  'char:marta': { body: '#3e8a5a', robe: true, apron: '#efe2c4', hair: '#8a4a2a', bun: true },
  'char:se': { body: '#4a6aa0', hat: 'straw', legs: '#6a5a48', beard: '#d8d4c8' },
  'char:laoke': { body: '#7a3a6a', trim: '#d8b860', hair: '#8a8a8a', beard: '#9a9a9a', wide: true },
  'char:huangliu': { body: '#d77a2a', hat: 'cap', hatColor: '#5a3a20', legs: '#4a4038' },
  'char:liu_shen': { body: '#b0406a', robe: true, apron: '#d8cfbb', hair: '#4a3a3a', bun: true },
  'char:peer': { body: '#2f7d84', trim: '#efe2c4', hair: '#c89a50', legs: '#3a3a48' },
  'char:bran': { body: '#2c2a34', robe: true, collar: '#f4f0e4', hair: '#7a6a60', hunch: true },
  'char:lian': { body: '#e07a8a', robe: true, hair: '#2a2024', long: true, apron: '#efe2c4', scarf: '#585c66' },
  'char:old_zhou': { body: '#7a5a3e', hat: 'cap', hatColor: '#3b5ca8', beard: '#cfc8b8', legs: '#4a4038' },
  'char:cloaked': { body: '#333b4a', robe: true, hat: 'hood', hatColor: '#29303d', shadowFace: true, cloak: '#252c38' },
  'char:pedlar': { body: '#b85c3a', trim: '#e6c264', hat: 'cap', hatColor: '#6b482e', pack: '#8c683e' },
  'char:dog': { animal: 'dog', body: '#d6a44e', ear: '#8a5d2a' },
  'char:square_crowd': { crowd: true, colors: ['#58749c', '#a85a46', '#5a845e'] },
  'char:square_few': { crowd: true, colors: ['#6c6c84', '#9c7c48'] },
  'char:kiln_master': { body: '#7c766e', apron: '#b8b2a6', hair: '#d2cec6', beard: '#c8c4bc', legs: '#4c4640' },
  'char:lao_jian': { body: '#5a6e4c', hat: 'straw', beard: '#8a7e6e', legs: '#4c4034' },

  // 官道、石桥、荒丘、黑松林、沼泽、河东与静湖
  'char:barto': { body: '#8c4e2e', trim: '#d8a642', hat: 'cap', hatColor: '#4e3424', beard: '#5a4232', wide: true, legs: '#3a3438' },
  'char:troll': { animal: 'troll', body: '#7a7e78', moss: '#4e6b48' },
  'char:loko': { body: '#4a7a78', trim: '#e6be5c', hat: 'cap', hatColor: '#8c3d46', hair: '#4a3228', prop: 'lute', legs: '#3d3744' },
  'char:courier': { body: '#485468', robe: true, hat: 'hood', hatColor: '#3a4658', cloak: '#354052', pack: '#7a5c3c' },
  'char:relay_boy': { body: '#5c7288', kid: true, hair: '#483428', pack: '#8a6842', legs: '#3e3a42' },
  'char:ghost': { body: '#8ea8b8', trim: '#c6dce8', hair: '#b8d0dc', ghost: true, legs: '#6d8798' },
  'char:hake': { body: '#4e4842', hat: 'cap', hatColor: '#36322e', beard: '#847e74', prop: 'shovel', legs: '#34302c' },
  'char:tun': { body: '#3c5842', hat: 'hood', hatColor: '#2f4634', beard: '#5a4838', pack: '#6e5236', legs: '#36322c' },
  'char:wo': { body: '#7e7d78', trim: '#a6a49c', hair: '#6a645e', beard: '#7e7870', legs: '#44403c' },
  'char:wolf_pack': { animal: 'wolves', body: '#5c6068' },
  'char:morga': { body: '#3a4a3c', robe: true, hat: 'kerchief', hatColor: '#5e4866', hair: '#cfc8be', hunch: true, scarf: '#88a878' },
  'char:frog': { animal: 'frog', body: '#4f6246', belly: '#8e966c' },
  'char:lost': { body: '#665c4a', hair: '#4e4438', legs: '#4a4236', scarf: '#8c7e62' },
  'char:laoya': { body: '#3a404c', robe: true, cloak: '#2c323e', hair: '#9e9c96', skin: '#d8d2c6' },
  'char:girl': { body: '#4d7394', robe: true, hair: '#232832', long: true, wet: true, skin: '#dce0e6' },
  'char:shrine_keeper': { body: '#5c584e', robe: true, hair: '#c4beb2', beard: '#c8c2b6', hunch: true },
  'char:smoke_keeper': { body: '#6a5b4e', robe: true, hat: 'kerchief', hatColor: '#7e6c5a', hair: '#bab4a8', hunch: true },
  'char:lao_geng': { body: '#4e6878', hat: 'straw', beard: '#c4beb2', prop: 'pole', legs: '#5c4e3e' },
  'char:lao_geng_after': { body: '#4e6878', hat: 'straw', beard: '#c4beb2', prop: 'pole', legs: '#5c4e3e' },
  'char:tow_five': { body: '#c8a07a', bareChest: true, hair: '#3e2c22', scarf: '#cbb889', legs: '#463e38', wide: true },

  // 银冠堡皇室与宫廷（核心主线角色）
  'char:king': { body: '#7a2634', robe: true, trim: '#f0ca68', hat: 'crown', hair: '#c8c4be', beard: '#d6d2cc', skin: '#dfd8cc' },
  'char:queen': { body: '#d8d4c8', robe: true, trim: '#b8b2a2', hat: 'veil', hatColor: '#e6e2d8', hair: '#3a3034', long: true },
  'char:li': { body: '#4c5c70', robe: true, apron: '#e6dfd0', hair: '#2e2426', bun: true },
  'char:seville': { body: '#242734', robe: true, trim: '#d8b458', cloak: '#1d202c', hair: '#565864', collar: '#e6e0d2' },
  'char:luoen': { body: '#6c7484', armor: true, trim: '#c8452e', hat: 'helm', hatColor: '#7c8496', prop: 'spear', legs: '#3a3c48' },
  'char:lode': { body: '#525b6c', armor: true, trim: '#e6c264', hat: 'helm', hatColor: '#667084', wide: true, beard: '#5c4a3a', legs: '#343642' },
  'char:doorman': { body: '#5a4e46', trim: '#c8a65a', hat: 'cap', hatColor: '#3c3638', beard: '#7a6e64', legs: '#3a363c' },
  'char:adrian': { body: '#4e2e46', robe: true, trim: '#d8b664', cloak: '#3b2236', hair: '#3c2e2c', prop: 'goblet' },
  'char:ji': { body: '#7c5646', robe: true, apron: '#efe6d4', hat: 'kerchief', hatColor: '#c8b896', hair: '#6a584c', bun: true },
  'char:wei_qi': { body: '#4c5260', trim: '#a6acb8', hair: '#b8b6b0', beard: '#aba9a2', hunch: true, legs: '#363842' },
  'char:bei_en': { body: '#7c6244', apron: '#5a442e', hair: '#4a3628', legs: '#44382c' },

  // 银冠城主城、药市、大教堂、金鹿客栈
  'char:cassian': { body: '#6c7078', robe: true, cloak: '#585c66', hat: 'hood', hatColor: '#5e626c', hair: '#484a52', collar: '#dfd8c8' },
  'char:irma': { body: '#363440', robe: true, collar: '#ebe6da', hair: '#5a4e46', trim: '#b89e5a' },
  'char:bellringer': { body: '#525056', robe: true, hair: '#c4c0b8', beard: '#b8b4ac', hunch: true },
  'char:a11_cellar_clerk': { body: '#4e4c52', robe: true, hair: '#c8c4bc', hunch: true, apron: '#7c7872' },
  'char:ni': { body: '#c86882', robe: true, apron: '#f0e4cc', hair: '#4a2e26', long: true, prop: 'flowers' },
  'char:sick_mother': { body: '#5e6878', robe: true, hat: 'kerchief', hatColor: '#9c8c72', hair: '#382c26' },
  'char:sick_child': { body: '#c8a674', robe: true, kid: true, hair: '#4a382c' },
  'char:beggar': { body: '#665e54', robe: true, beard: '#c8c4bc', hair: '#b8b4ac', hunch: true },
  'char:chip': { body: '#4c7066', apron: '#e8dec6', hair: '#5a3a26', legs: '#3c3a42' },
  'char:golden_deer_keeper': { body: '#6e4838', apron: '#efe6d2', trim: '#d8b25a', hair: '#423228', wide: true, legs: '#3a3438' },
  'char:corner_table': { body: '#3e424c', cloak: '#2c303a', hair: '#7a7c84', collar: '#b8b6b0', legs: '#2a2c34' },

  // 银冠城市集与药市后巷
  'char:lu': { body: '#3c629c', robe: true, apron: '#4e78b4', hair: '#382a26', bun: true },
  'char:greta': { body: '#7c3c3c', apron: '#c6c0b6', hair: '#4e3226', wide: true, prop: 'cleaver', legs: '#3c3436' },
  'char:ende': { body: '#7c5c3e', apron: '#c8aa78', hair: '#523826', legs: '#443a32' },
  'char:rop': { body: '#5a4e42', robe: true, hat: 'cap', hatColor: '#3e362e', beard: '#8c867c' },
  'char:tim': { body: '#6c7e58', kid: true, hair: '#523824', legs: '#56483a' },
  'char:pawnbroker': { body: '#4c4654', robe: true, trim: '#c8a454', hair: '#969298', beard: '#8c888e' },
  'char:cui_sao': { body: '#6c5a74', robe: true, scarf: '#c6b89e', hair: '#3a2c2c', bun: true },
  'char:lao_kuang': { body: '#686258', hat: 'cap', hatColor: '#4c463e', beard: '#d0ccc4', hunch: true, legs: '#403c36' },
  'char:pinner': { body: '#7c6242', apron: '#584836', hair: '#4e3c2e', trim: '#e2b852', legs: '#3a363c' },

  // 银冠城南仓、北门、城南与南塘
  'char:dou_po': { body: '#4a5a78', robe: true, apron: '#3b5ca8', hair: '#d2cec6', bun: true, hunch: true },
  'char:han_sao': { body: '#a84c3e', robe: true, apron: '#efe4cc', hat: 'kerchief', hatColor: '#d8a644', hair: '#3a2822' },
  'char:old_soup': { body: '#827e76', robe: true, hair: '#c6c2ba', beard: '#bebaa8', hunch: true },
  'char:a_gui': { body: '#6e5c48', trim: '#b09062', hair: '#3e2c22', legs: '#443c36' },
  'char:xiao_liu': { body: '#64765e', hair: '#4a3628', legs: '#46403a' },
  'char:da_shun': { body: '#7a523c', wide: true, hair: '#362620', trim: '#cbb68a', legs: '#3e3632' },
  'char:jiang_sao': { body: '#4e7660', robe: true, apron: '#dfd4bc', hair: '#423028', bun: true },
  'char:jiang_man': { body: '#645c50', beard: '#7e766a', hair: '#564e44', legs: '#3e3a34' },
  'char:tiao_dan': { body: '#78664c', hat: 'straw', prop: 'pole', legs: '#4a4034' },
  'char:tong_sao': { body: '#8a4e42', robe: true, apron: '#e6dac0', hair: '#4c3428', bun: true },
  'char:zhou_mazi': { body: '#6e5244', hat: 'cap', hatColor: '#4c382e', beard: '#5a483c', legs: '#3e3836' },
  'char:song_che': { body: '#72624c', hat: 'cap', hatColor: '#524434', beard: '#9c9488', legs: '#423c36' },
  'char:cang_li': { body: '#3e546e', robe: true, trim: '#d4b464', hair: '#7c7a78' },
  'char:qian_si': { body: '#5a4468', robe: true, trim: '#e6be5c', wide: true, hair: '#46383e' },
  'char:lao_ge': { body: '#847e74', apron: '#d4cec2', wide: true, hair: '#78726a', legs: '#48443e' },
  'char:ge_liu': { body: '#586270', armor: true, hat: 'cap', hatColor: '#3e4450', beard: '#6a6258', legs: '#383c44' },
  'char:a_shao': { body: '#5a5c54', robe: true, scarf: '#a89c86', hair: '#443c36', bun: true },
  'char:qi_watch': { body: '#485262', hat: 'cap', hatColor: '#343c48', beard: '#686258', legs: '#343840' },
  'char:gu_san': { body: '#6e4e38', trim: '#b89458', hair: '#3e2c22', cloak: '#4e3828', legs: '#3e3630' },
  'char:lu_wu': { body: '#6a503a', beard: '#5a4838', hair: '#42342a', legs: '#443c34' },

  // 西关外与三棵树
  'char:a_sang': { body: '#587464', robe: true, scarf: '#d4c4a0', hair: '#3a2c26', bun: true },
  'char:a_sang_tt': { body: '#587464', robe: true, scarf: '#d4c4a0', hair: '#3a2c26', bun: true },
  'char:xiao_man': { body: '#7c6e58', robe: true, kid: true, hair: '#463428' },
  'char:xiao_man_tt': { body: '#7c6e58', robe: true, kid: true, hair: '#463428' },
  'char:nie_wu': { body: '#3c5666', robe: true, trim: '#c8b688', hair: '#9e9c96', bun: true },
  'char:lao_jiao': { body: '#6e5c46', hat: 'cap', hatColor: '#4c3e2e', beard: '#a69e90', pack: '#7c6244', legs: '#423a32' },
  'char:tt_quan': { body: '#8e887e', apron: '#dcd6ca', hair: '#b8b2a6', wide: true, legs: '#4e4842' },
  'char:tt_ran': { body: '#5a6258', robe: true, hat: 'kerchief', hatColor: '#dcd6c8', hair: '#c8c4bc', hunch: true },
  'char:tt_dou': { body: '#8c6a4a', hat: 'cap', hatColor: '#5c4632', legs: '#483e34' },
}

const PALETTE_GEN = ['#4a789c', '#8c4e72', '#4a8568', '#b86842', '#6f649c', '#9c8642', '#a84e58', '#3c7a7e']
const HAIRS_GEN = ['#382820', '#5a3a26', '#7e6a58', '#252026', '#9a8c7e']

export function lookFor(id) {
  if (LOOKS[id]) return LOOKS[id]
  const h = hashStr(String(id || 'npc'))
  return {
    body: PALETTE_GEN[h % PALETTE_GEN.length],
    hair: HAIRS_GEN[(h >>> 4) % HAIRS_GEN.length],
    hat: (h >>> 8) % 4 === 0 ? 'cap' : (h >>> 8) % 7 === 0 ? 'hood' : null,
    hatColor: shade(PALETTE_GEN[(h >>> 3) % PALETTE_GEN.length], -18),
    robe: (h >>> 11) % 3 === 0,
    beard: (h >>> 13) % 5 === 0 ? HAIRS_GEN[(h >>> 5) % HAIRS_GEN.length] : null,
    scarf: (h >>> 15) % 4 === 0 ? '#dfd2b2' : null,
    legs: '#3f3c48',
  }
}

function drawDogSprite(s, dir, step) {
  return drawPx(16, 16, (d) => {
    const flip = dir === 'left'
    const bx = flip ? 4 : 3
    d.r(bx, 8, 9, 5, s.body); d.r(bx + 1, 7, 7, 1, shade(s.body, 16))
    const hx = flip ? 2 : 10
    d.r(hx, 5, 4, 5, s.body); d.r(flip ? hx + 2 : hx, 5, 2, 3, s.ear); d.p(flip ? hx : hx + 3, 7, INK)
    d.r(flip ? 13 : 2, step ? 6 : 7, 2, 2, s.ear)
    const l1 = step ? 13 : 12, l2 = step ? 12 : 13
    d.r(bx + 1, 12, 2, l1 - 10, shade(s.body, -20)); d.r(bx + 6, 12, 2, l2 - 10, shade(s.body, -20))
  }, { outline: INK })
}

function drawTrollSprite(s, dir, step) {
  return drawPx(24, 28, (d) => {
    const bob = step ? -1 : 0
    // 石质厚重巨体 + 苔藓肩头
    d.r(4, 11 + bob, 16, 13, s.body)
    d.r(5, 10 + bob, 14, 3, shade(s.body, 16))
    d.r(5, 11 + bob, 5, 3, s.moss); d.r(15, 12 + bob, 4, 3, s.moss)
    d.r(2, 14 + bob, 3, 9, shade(s.body, -14)); d.r(19, 14 + bob, 3, 9, shade(s.body, -14))
    // 石面头部
    d.r(7, 4 + bob, 10, 7, shade(s.body, 10))
    d.hl(7, 5 + bob, 10, shade(s.body, 22))
    if (dir !== 'up') {
      d.r(9, 7 + bob, 2, 2, '#2a2c2a'); d.r(13, 7 + bob, 2, 2, '#2a2c2a')
      d.p(9, 7 + bob, '#d8c272'); d.p(13, 7 + bob, '#d8c272')
      d.hl(10, 10 + bob, 4, '#444644')
    }
    // 粗石腿
    d.r(5, 23, 5, 4, shade(s.body, -20)); d.r(14, 23, 5, 4, shade(s.body, -20))
  }, { outline: INK })
}

function drawFrogSprite(s, dir, step) {
  return drawPx(20, 18, (d) => {
    const puff = step ? 1 : 0
    d.ell(10, 11, 7, 5, s.body)
    d.ell(10, 12 + puff, 5, 3 + puff, s.belly)
    // 鼓出的双眼
    d.r(5, 4, 3, 3, s.body); d.r(12, 4, 3, 3, s.body)
    d.p(6, 5, '#e8c44a'); d.p(13, 5, '#e8c44a')
    d.r(3, 13, 3, 3, shade(s.body, -16)); d.r(14, 13, 3, 3, shade(s.body, -16))
  }, { outline: INK })
}

function drawWolvesSprite(s, dir, step) {
  return drawPx(26, 20, (d) => {
    const drawWolf = (ox, oy, big, scar) => {
      const b = big ? 1 : 0
      d.r(ox + 1, oy + 4, 8 + b, 5 + b, s.body)
      d.r(ox + 2, oy + 3, 6 + b, 2, shade(s.body, 14))
      if (scar) d.r(ox + 4, oy + 4, 3, 2, '#b6aea2')
      d.r(ox + 7 + b, oy + 2, 4, 4, shade(s.body, 8))
      d.p(ox + 8 + b, oy + 1, s.body); d.p(ox + 10 + b, oy + 1, s.body)
      d.p(ox + 10 + b, oy + 3, '#f2d060')
      d.r(ox + 2, oy + 9 + b, 2, 3, shade(s.body, -18)); d.r(ox + 7 + b, oy + 9 + b, 2, 3, shade(s.body, -18))
    }
    drawWolf(1, 5 + (step ? -1 : 0), false, false)
    drawWolf(13, 6, false, true)
    drawWolf(7, 8, true, false)
  }, { outline: INK })
}

function drawCrowdSprite(s, step) {
  return drawPx(22, 22, (d) => {
    const offsets = s.colors.length >= 3
      ? [[2, 4, s.colors[0]], [11, 5, s.colors[1]], [6, 9, s.colors[2]]]
      : [[3, 6, s.colors[0]], [11, 8, s.colors[1]]]
    for (let i = 0; i < offsets.length; i++) {
      const [ox, oy, col] = offsets[i]
      const bob = (step && i % 2) ? -1 : 0
      d.r(ox + 1, oy + 5 + bob, 6, 6, col); d.r(ox + 2, oy + 1 + bob, 4, 4, SKIN_DEF); d.r(ox + 2, oy + bob, 4, 2, '#3d2c24')
      d.p(ox + 3, oy + 3 + bob, INK); d.p(ox + 5, oy + 3 + bob, INK)
      d.r(ox + 2, oy + 11, 2, 2, '#332e36'); d.r(ox + 5, oy + 11, 2, 2, '#332e36')
    }
  }, { outline: INK })
}

function drawHumanSprite(s, dir, step) {
  const kid = !!s.kid
  const yOff = (kid ? 3 : 0) + (s.hunch ? 1 : 0)
  const bob = step === 1 ? -1 : 0
  const skin = s.shadowFace ? '#232732' : s.ghost ? '#cfe4ee' : (s.skin ?? SKIN_DEF)
  const bodyDark = shade(s.body, -22)
  const bodyHi = shade(s.body, 16)
  const w = s.wide ? 10 : 8
  const x0 = ((16 - w) / 2) | 0

  return drawPx(16, 22, (d) => {
    if (s.ghost) d.g.globalAlpha = 0.82
    const legCol = s.legs ?? '#3f3b48'
    const lShift = step === 1 ? 1 : 0
    if (!s.robe) {
      d.r(5, 16 - lShift, 2, 4, legCol)
      d.r(9, 16, 2, 4 - (step === 2 ? 1 : 0), legCol)
    }
    d.r(5, 19 - lShift, 2, 1, '#261e1a')
    d.r(9, 19 - (step === 2 ? 1 : 0), 2, 1, '#261e1a')
    if (s.ghost) {
      // 无名鬼兵插在小腿的新箭杆（直取 world.json）
      d.hl(10, 17, 5, '#ece4d0'); d.p(15, 17, '#ffffff')
    }

    const bodyTop = 10 + yOff + bob
    const bodyH = (s.robe ? 9 : 7) - (kid ? 1 : 0)
    if (s.cloak) {
      d.r(x0 - 1, bodyTop, w + 2, bodyH + 1, s.cloak)
    }
    d.r(x0, bodyTop, w, bodyH, s.body)
    d.vl(x0, bodyTop, bodyH, bodyDark); d.vl(x0 + w - 1, bodyTop, bodyH, bodyDark)
    d.hl(x0 + 1, bodyTop, w - 2, bodyHi)

    if (s.armor) {
      d.r(x0 + 1, bodyTop + 1, w - 2, 4, shade(s.body, 22))
      d.hl(x0, bodyTop, w, '#aeb6c6')
      d.hl(x0 + 1, bodyTop + 5, w - 2, '#5a4330')
    }
    if (s.bareChest) {
      d.hl(x0 + 1, bodyTop + 1, w - 2, '#dfb68e')
      // 纤夫斜跨粗绳
      for (let i = 0; i < 6; i++) d.p(x0 + 1 + i, bodyTop + i, '#cbb889')
    }
    if (s.trim) { d.hl(x0, bodyTop + bodyH - 1, w, s.trim); if (dir === 'down') d.vl(7, bodyTop + 1, bodyH - 2, s.trim) }
    if (s.apron && dir !== 'up') d.r(x0 + 2, bodyTop + 2, w - 4, bodyH - 2, s.apron)
    if (s.collar && dir === 'down') d.r(6, bodyTop, 4, 2, s.collar)
    if (s.scarf) { d.r(x0 + 1, bodyTop, w - 2, 2, s.scarf); if (dir === 'down') d.r(x0 + w - 3, bodyTop + 2, 2, 3, s.scarf) }
    if (s.wet) {
      d.p(x0 + 1, bodyTop + bodyH - 1, '#98c4dc'); d.p(x0 + w - 2, bodyTop + bodyH - 1, '#98c4dc')
    }
    if (dir === 'down' || dir === 'up') {
      d.r(x0 - 1, bodyTop + 1, 1, 4, bodyDark); d.r(x0 + w, bodyTop + 1, 1, 4, bodyDark)
      d.p(x0 - 1, bodyTop + 5, skin); d.p(x0 + w, bodyTop + 5, skin)
    }
    // 特色手持物
    if (s.prop === 'lute') {
      d.ell(9, bodyTop + 4, 3, 2.5, '#b88248'); d.hl(4, bodyTop + 2, 6, '#6e4c2e')
    } else if (s.prop === 'spear') {
      d.vl(x0 + w + 1, 2, 18, '#6e5236'); d.r(x0 + w, 1, 3, 3, '#c8d0de')
    } else if (s.prop === 'shovel') {
      d.vl(x0 + w + 1, 4, 15, '#7a5c3e'); d.r(x0 + w, 17, 3, 3, '#8a909e')
    } else if (s.prop === 'pole') {
      d.vl(x0 + w + 1, 2, 18, '#96764c')
    } else if (s.prop === 'goblet') {
      d.r(x0 + w, bodyTop + 2, 2, 3, '#e6c264'); d.p(x0 + w, bodyTop + 2, '#9c2c3c')
    } else if (s.prop === 'flowers') {
      d.r(x0 - 2, bodyTop + 2, 3, 3, '#e888a4'); d.p(x0 - 1, bodyTop + 1, '#ffe078')
    } else if (s.prop === 'cleaver') {
      d.r(x0 + w, bodyTop + 3, 3, 3, '#bcc4d2')
    }

    if (s.pack) {
      if (dir === 'up') { d.r(5, bodyTop + 1, 6, 5, s.pack); d.p(6, bodyTop + 2, '#efe2c4'); d.p(9, bodyTop + 4, '#efe2c4') }
      else if (dir === 'left') d.r(x0 + w - 1, bodyTop + 1, 3, 5, s.pack)
      else if (dir === 'right') d.r(x0 - 2, bodyTop + 1, 3, 5, s.pack)
    }

    const hy = 3 + yOff + bob
    if (s.long && s.hair) d.r(4, hy + 4, 8, 5, s.hair)
    d.r(5, hy + 1, 6, 6, skin); d.r(4, hy + 2, 8, 4, skin)

    if (dir === 'up') {
      d.r(4, hy + 1, 8, 6, s.hair ?? s.hatColor ?? '#3a2a22')
    } else {
      if (s.hair) { d.r(4, hy, 8, 3, s.hair); d.p(4, hy + 3, s.hair); d.p(11, hy + 3, s.hair) }
      const eyeCol = s.shadowFace ? '#92a8bd' : s.ghost ? '#3c5868' : INK
      if (dir === 'down') {
        d.p(6, hy + 4, eyeCol); d.p(9, hy + 4, eyeCol)
        if (s.beard) d.r(5, hy + 5, 6, 3, s.beard)
      } else if (dir === 'left') {
        d.p(5, hy + 4, eyeCol); if (s.beard) d.r(4, hy + 5, 4, 3, s.beard)
      } else {
        d.p(10, hy + 4, eyeCol); if (s.beard) d.r(8, hy + 5, 4, 3, s.beard)
      }
    }
    if (s.bun) d.r(6, hy - 1, 4, 2, s.hair ?? '#3a2a22')

    const hc = s.hatColor ?? s.body
    if (s.hat === 'hood') {
      d.r(4, hy - 1, 8, 3, hc); d.r(3, hy + 1, 2, 6, shade(hc, -14)); d.r(11, hy + 1, 2, 6, shade(hc, -14))
      if (dir === 'up') d.r(4, hy, 8, 7, hc)
    } else if (s.hat === 'straw') {
      d.r(2, hy + 1, 12, 2, '#d8be78'); d.r(5, hy - 1, 6, 2, '#cbb06a'); d.hl(5, hy + 1, 6, '#b04832')
    } else if (s.hat === 'sou') {
      d.r(2, hy + 1, 12, 2, hc); d.r(5, hy - 1, 6, 2, shade(hc, 14))
    } else if (s.hat === 'cap') {
      d.r(4, hy - 1, 8, 3, hc); d.r(3, hy + 1, 10, 1, shade(hc, -20))
    } else if (s.hat === 'kerchief') {
      d.r(4, hy - 1, 8, 3, hc); d.p(6, hy, '#efe2c4'); d.p(9, hy, '#efe2c4')
    } else if (s.hat === 'helm') {
      d.r(4, hy - 1, 8, 3, hc); d.r(3, hy + 1, 10, 2, shade(hc, 18)); d.vl(7, hy, 3, '#c8d2e0')
    } else if (s.hat === 'crown') {
      d.r(4, hy - 1, 8, 2, '#d8dce6'); d.p(5, hy - 2, '#f0ca68'); d.p(8, hy - 2, '#ffffff'); d.p(10, hy - 2, '#f0ca68')
    } else if (s.hat === 'veil') {
      d.r(4, hy - 1, 8, 2, hc); d.r(3, hy + 1, 2, 7, shade(hc, -10)); d.r(11, hy + 1, 2, 7, shade(hc, -10))
    }
    d.g.globalAlpha = 1
  }, { outline: INK })
}

const spriteCache = new Map()
export function charSprite(id, dir = 'down', step = 0) {
  const key = `${id}|${dir}|${step}`
  if (spriteCache.has(key)) return spriteCache.get(key)
  const s = lookFor(id)
  let c
  if (s.animal === 'dog') c = drawDogSprite(s, dir, step % 2)
  else if (s.animal === 'troll') c = drawTrollSprite(s, dir, step % 2)
  else if (s.animal === 'frog') c = drawFrogSprite(s, dir, step % 2)
  else if (s.animal === 'wolves') c = drawWolvesSprite(s, dir, step % 2)
  else if (s.crowd) c = drawCrowdSprite(s, step % 2)
  else c = drawHumanSprite(s, dir, step)
  spriteCache.set(key, c)
  return c
}

const portraitCache = new Map()
export function portraitDataUrl(id) {
  const key = String(id || 'x')
  if (portraitCache.has(key)) return portraitCache.get(key)
  const isChar = key === 'player' || key.startsWith('char:')
  const { c, g } = makeCanvas(16, 16)
  const h = hashStr(key)
  g.fillStyle = key === 'player' ? '#3a2626' : `hsl(${h % 360} 22% 24%)`
  g.fillRect(0, 0, 16, 16)
  g.fillStyle = 'rgba(255,245,220,0.08)'
  g.fillRect(1, 1, 14, 1)

  if (isChar) {
    const sp = charSprite(key, 'down', 0)
    const s = lookFor(key)
    if (s.animal === 'dog') g.drawImage(sp, 0, 1, 16, 14, 0, 1, 16, 14)
    else if (s.animal === 'troll') g.drawImage(sp, 3, 2, 18, 18, 0, 0, 16, 16)
    else if (s.animal === 'frog') g.drawImage(sp, 2, 2, 16, 15, 0, 1, 16, 15)
    else if (s.animal === 'wolves') g.drawImage(sp, 4, 2, 18, 16, 0, 1, 16, 15)
    else if (s.crowd) g.drawImage(sp, 2, 2, 18, 16, 0, 1, 16, 15)
    else g.drawImage(sp, 1, s.kid ? 3 : 0, 14, 15, 1, 1, 14, 15)
  } else {
    const sp = itemSprite(key)
    const scale = Math.min(13 / sp.width, 13 / sp.height)
    const dw = Math.max(4, Math.round(sp.width * scale)), dh = Math.max(4, Math.round(sp.height * scale))
    g.drawImage(sp, ((16 - dw) / 2) | 0, ((16 - dh) / 2) | 0, dw, dh)
  }

  const url = c.toDataURL('image/png')
  portraitCache.set(key, url)
  return url
}
