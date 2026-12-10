// 俯视角像素 RPG 渲染引擎（全天候氛围光影 + 零 GC 池化高性能版）：
// - 整数倍清晰像素（2×/3×/4×）与物理像素对齐（zoom * dpr 零抖动、每帧重置 transform）
// - 性能优化：视口裁剪（瓦片/建筑/景物/光源/粒子）、离屏静态地面缓存、离屏径向光晕/暗角贴图缓存（热路径零 createRadialGradient）、
//   定长对象池零 GC 分配、document.hidden 自动停绘、低开销模式（setLowOverhead）
// - 完整兼容 @art-maps 扩展元数据（ANIMATED_TILES / STAGE_SPRITES / lights / windows / particles / biome / region / ambient）
// - 演出视觉：昼夜/暴雨闪电/沼泽荧光雾/城堡火把与尘埃/静湖月辉、平滑转场幕布与虹膜、镜头焦点平移、全套漫画情绪、低血险境红晕、灵光金脉、得物聚光灯、开锁破封星爆、结局宽银幕

import * as Sprites from './sprites.js'

const TILE = Sprites.TILE

// 光源默认参数（支持原景物、@art-maps 新增景物与 map.lights 锚点）
const LIGHT_KIND_DEFAULTS = {
  furnace:      { color: [255, 148, 52],  radius: 48, intensity: 0.44, flicker: 0.14 },
  herbFurnace:  { color: [246, 178, 86],  radius: 38, intensity: 0.36, flicker: 0.12 },
  hearth:       { color: [255, 166, 68],  radius: 46, intensity: 0.40, flicker: 0.12 },
  fireplace:    { color: [255, 164, 66],  radius: 46, intensity: 0.40, flicker: 0.12 },
  bonfire:      { color: [255, 152, 54],  radius: 52, intensity: 0.46, flicker: 0.16 },
  campfire:     { color: [255, 158, 58],  radius: 44, intensity: 0.40, flicker: 0.15 },
  brazier:      { color: [255, 162, 62],  radius: 42, intensity: 0.38, flicker: 0.14 },
  torch:        { color: [255, 178, 78],  radius: 36, intensity: 0.34, flicker: 0.13 },
  chandelier:   { color: [255, 212, 126], radius: 46, intensity: 0.34, flicker: 0.08 },
  candelabra:   { color: [255, 208, 120], radius: 34, intensity: 0.30, flicker: 0.09 },
  candle:       { color: [255, 214, 124], radius: 26, intensity: 0.28, flicker: 0.09 },
  clayLamp:     { color: [255, 196, 102], radius: 28, intensity: 0.28, flicker: 0.09 },
  lantern:      { color: [255, 210, 118], radius: 32, intensity: 0.30, flicker: 0.07 },
  streetlamp:   { color: [255, 212, 124], radius: 38, intensity: 0.32, flicker: 0.05 },
  lamp:         { color: [255, 212, 122], radius: 28, intensity: 0.28, flicker: 0.07 },
  cauldron:     { color: [132, 228, 146], radius: 36, intensity: 0.30, flicker: 0.11 },
  greenSmoke:   { color: [122, 224, 142], radius: 38, intensity: 0.28, flicker: 0.10 },
  shrineLamp:   { color: [176, 224, 248], radius: 32, intensity: 0.28, flicker: 0.06 },
  window:       { color: [198, 222, 248], radius: 38, intensity: 0.22, flicker: 0.02 },
  stainedGlass: { color: [164, 206, 246], radius: 44, intensity: 0.24, flicker: 0.02 },
  moonShaft:    { color: [184, 218, 255], radius: 48, intensity: 0.32, flicker: 0.04 },
  moonstone:    { color: [184, 218, 255], radius: 44, intensity: 0.30, flicker: 0.05 },
}

const EMBER_PROP_KINDS = new Set(['furnace', 'herbFurnace', 'hearth', 'fireplace', 'brazier', 'campfire', 'bonfire', 'torch'])
const WATER_TILE_RE = /(water|shallow|river|lake|pond|stream|fountain|puddle)/i

// 昼夜与地貌氛围色阶 [r, g, b, tintAlpha, vignetteAlpha]
const ATMO_GRADES = {
  morning:   [255, 224, 174, 0.09, 0.14],
  dawn:      [255, 202, 148, 0.14, 0.18],
  day:       [255, 244, 218, 0.04, 0.10],
  clear:     [255, 244, 220, 0.03, 0.10],
  overcast:  [48,  66,  86,  0.14, 0.22],
  storm:     [24,  36,  54,  0.28, 0.38],
  dusk:      [148, 76,  56,  0.20, 0.30],
  night:     [16,  24,  52,  0.42, 0.48],
  moonlight: [42,  74,  126, 0.30, 0.38],
  marsh:     [36,  64,  58,  0.24, 0.36],
  eerie:     [30,  58,  48,  0.26, 0.42],
  mist:      [112, 134, 138, 0.16, 0.30],
  castle:    [24,  22,  34,  0.24, 0.40],
  royal:     [46,  34,  28,  0.16, 0.36],
  damp:      [28,  40,  52,  0.22, 0.42],
  cave:      [12,  12,  22,  0.38, 0.56],
}

const CINEMATIC_MOODS = {
  dawn:      { tint: 'rgba(248, 202, 120, 0.12)', vigAlpha: 0.58 },
  crown:     { tint: 'rgba(130, 96, 48, 0.14)',   vigAlpha: 0.68 },
  shadow:    { tint: 'rgba(20, 26, 42, 0.22)',    vigAlpha: 0.72 },
  mist:      { tint: 'rgba(134, 154, 166, 0.14)', vigAlpha: 0.58 },
  moonlight: { tint: 'rgba(110, 164, 232, 0.16)', vigAlpha: 0.66 },
  climax:    { tint: 'rgba(84, 52, 46, 0.14)',    vigAlpha: 0.64 },
}

const EMOTE_STYLE = {
  '!':  { bg: '#fff4e6', fg: '#d64532', border: '#24171a', anim: 'shake' },
  '?':  { bg: '#eef5fc', fg: '#2b5e96', border: '#1b202b', anim: 'tilt' },
  '…':  { bg: '#f1eee6', fg: '#4c5564', border: '#201e24', anim: 'pulse' },
  '♥':  { bg: '#fff0f3', fg: '#d9456a', border: '#2a161e', anim: 'bounce' },
  '💢': { bg: '#ffece8', fg: '#d43a2e', border: '#2a1414', anim: 'shake' },
  '💧': { bg: '#ecf7ff', fg: '#3282c8', border: '#182432', anim: 'drop' },
  '✦':  { bg: '#fff8de', fg: '#c88412', border: '#2b2010', anim: 'bounce' },
  '💡': { bg: '#fff8de', fg: '#c88412', border: '#2b2010', anim: 'bounce' },
  '♪':  { bg: '#fef7e4', fg: '#b56e18', border: '#261e12', anim: 'bounce' },
  '⚡': { bg: '#fff7d4', fg: '#c87c08', border: '#261d10', anim: 'shake' },
  '💤': { bg: '#edf2fa', fg: '#44629a', border: '#1b2234', anim: 'pulse' },
}

const LEAF_COLORS = ['#c98642', '#a85a34', '#d4aa4f', '#8e6b3a']

function hashStr(s) {
  let h = 2166136261 >>> 0
  const str = String(s || '')
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

function parseColorRgb(col) {
  if (Array.isArray(col) && col.length >= 3) return [col[0] | 0, col[1] | 0, col[2] | 0]
  if (typeof col === 'string' && col.startsWith('#') && col.length >= 7) {
    const n = parseInt(col.slice(1, 7), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  return [255, 198, 108]
}

// 预分配对象池（零运行时 GC）
function makePool(cap, initFn) {
  const arr = new Array(cap)
  for (let i = 0; i < cap; i++) arr[i] = initFn()
  return arr
}

function allocSlot(pool) {
  for (let i = 0; i < pool.length; i++) {
    if (!pool[i].active) {
      pool[i].active = true
      return pool[i]
    }
  }
  return null
}

function createRadialSprite(size, innerRgba, midRgba, outerRgba) {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d')
  const h = size / 2
  const gr = g.createRadialGradient(h, h, 1, h, h, h)
  gr.addColorStop(0, innerRgba)
  gr.addColorStop(0.45, midRgba)
  gr.addColorStop(1, outerRgba)
  g.fillStyle = gr
  g.fillRect(0, 0, size, size)
  return c
}

function createVignetteSprite(r, g, b) {
  if (typeof document === 'undefined') return null
  const size = 256
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')
  const h = size / 2
  const gr = ctx.createRadialGradient(h, h, h * 0.42, h, h, h * 1.12)
  gr.addColorStop(0, `rgba(${r},${g},${b},0)`)
  gr.addColorStop(1, `rgba(${r},${g},${b},1)`)
  ctx.fillStyle = gr
  ctx.fillRect(0, 0, size, size)
  return c
}

export class PixelRenderer {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.zoom = 3
    this.camCX = 0
    this.camCY = 0
    this.drawCamX = 0
    this.drawCamY = 0
    this.camInit = false
    this.camSnap = false
    this.map = null
    this.tileCache = null
    this.waterCoords = []
    this._autoEmberSpots = []

    this.lowOverhead = false

    // 镜头焦点平移
    this.camFocus = null // { tx, ty, until, startedAt, pulse }

    // 天气与昼夜氛围
    this._raining = true
    this.atmosphere = {
      timeOfDay: 'overcast',
      weather: 'rain',
      mood: null,
    }
    this._gradeCur = [...ATMO_GRADES.overcast]

    // 离屏径向光源与暗角贴图缓存（热路径零 createRadialGradient）
    this._lightSpriteCache = new Map()
    this._vigDark = createVignetteSprite(10, 10, 16)
    this._vigDanger = createVignetteSprite(196, 32, 28)
    this._vigClue = createVignetteSprite(246, 214, 114)

    // 固定容量粒子对象池（零每帧 GC）
    this.rainDrops = makePool(72, () => ({
      x: Math.random(), y: Math.random(),
      len: 6 + Math.random() * 7,
      spd: 0.72 + Math.random() * 0.52,
    }))
    this.splashes = makePool(36, () => ({ active: false, x: 0, y: 0, age: 0, life: 0.35 }))
    this.smokes = makePool(24, () => ({ active: false, x: 0, y: 0, vx: 0, age: 0, life: 2.5 }))
    this.sparks = makePool(32, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0.5 }))
    this.sparkles = makePool(84, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, color: '#f6d672', age: 0, life: 0.6 }))
    this.biomeParticles = makePool(44, () => ({
      active: false, kind: 'dust', x: 0, y: 0, vx: 0, vy: 0, w: 0, h: 0, phase: 0, size: 1, color: '#fff',
    }))
    this.unlockRings = makePool(8, () => ({ active: false, tx: 0, ty: 0, color: '#ffe082', born: 0, dur: 680 }))
    this.floats = makePool(18, () => ({ active: false, tx: 0, ty: 0, text: '', color: '#f4d36c', born: 0, dur: 2200 }))

    // 演出状态容器
    this.bubbles = new Map()
    this.emotes = new Map()
    this.itemFlights = []
    this.itemSpotlights = []
    this.diceAnim = null
    this.beacon = null
    this.banner = null

    // 屏幕演出叠层
    this.shakeAmp = 0
    this.damageFlash = 0
    this.dangerLevel = 0
    this.cluePulse = null
    this.lightning = null
    this.transition = null
    this.cinematic = { active: false, progress: 0, mood: 'climax', bars: true }

    // 复用每帧临时数组（零每帧数组分配）
    this._drawables = []
    this._sortedActors = []
    this._placed = []
    this._lights = []
    this._bubbleBoxes = new Map()

    this.hoveredId = null
    this.hoveredExit = null
    this.hoveredDoor = null
    this.clickRipple = null
    this.resize()
  }

  get raining() {
    return this._raining
  }

  set raining(v) {
    const next = Boolean(v)
    this._raining = next
    if (!next && (this.atmosphere.weather === 'rain' || this.atmosphere.weather === 'storm' || this.atmosphere.weather === 'drizzle')) {
      this.atmosphere.weather = 'clear'
      if (this.atmosphere.timeOfDay === 'overcast' || this.atmosphere.timeOfDay === 'storm') {
        this.atmosphere.timeOfDay = 'day'
      }
    } else if (next && this.atmosphere.weather === 'clear') {
      this.atmosphere.weather = 'rain'
      if (this.atmosphere.timeOfDay === 'day' || this.atmosphere.timeOfDay === 'clear') {
        this.atmosphere.timeOfDay = 'overcast'
      }
    }
  }

  setLowOverhead(flag) {
    this.lowOverhead = Boolean(flag)
    return this.lowOverhead
  }

  setQuality(mode = 'high') {
    this.lowOverhead = mode === 'low' || mode === 'minimal'
    return this.lowOverhead ? 'low' : 'high'
  }

  _getLightSprite(r, g, b) {
    const key = `${r},${g},${b}`
    let sp = this._lightSpriteCache.get(key)
    if (!sp) {
      sp = createRadialSprite(96, `rgba(${r},${g},${b},1)`, `rgba(${r},${g},${b},0.38)`, `rgba(${r},${g},${b},0)`)
      if (sp) this._lightSpriteCache.set(key, sp)
    }
    return sp
  }

  _clearPool(pool) {
    for (let i = 0; i < pool.length; i++) pool[i].active = false
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.cssW = Math.max(320, Math.floor(rect.width))
    this.cssH = Math.max(240, Math.floor(rect.height))
    this.canvas.width = Math.floor(this.cssW * dpr)
    this.canvas.height = Math.floor(this.cssH * dpr)
    this.dpr = dpr
  }

  setZoom(z) {
    const next = Math.max(2, Math.min(4, Math.round(z)))
    if (next !== this.zoom) {
      this.zoom = next
      this.camSnap = true
    }
    return this.zoom
  }

  setMap(map) {
    this.map = map
    this.camInit = false
    this.camFocus = null
    this._clearPool(this.smokes)
    this._clearPool(this.sparks)
    this._clearPool(this.splashes)
    this._clearPool(this.biomeParticles)
    this._clearPool(this.unlockRings)
    this._autoEmberSpots = []
    for (const pr of map?.props || []) {
      if (EMBER_PROP_KINDS.has(pr.kind)) this._autoEmberSpots.push([pr.tx, pr.ty - 0.55])
    }
    this.bakeGround(map)
    this._seedBiomeParticles(map)
  }

  getTileAt(tx, ty) {
    const map = this.map
    if (!map || !map.tiles) return 'road'
    const gx = Math.max(0, Math.min(map.W - 1, Math.floor(tx)))
    const gy = Math.max(0, Math.min(map.H - 1, Math.floor(ty)))
    return map.tiles[gy * map.W + gx] || 'road'
  }

  bakeGround(map) {
    const { W, H, tiles } = map
    const TILES = Sprites.TILES
    const animSet = Sprites.ANIMATED_TILES
    const c = document.createElement('canvas')
    c.width = W * TILE
    c.height = H * TILE
    const g = c.getContext('2d')
    g.imageSmoothingEnabled = false
    this.waterCoords = []

    const fallbackPool = TILES.grass || Object.values(TILES)[0]
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = tiles[y * W + x]
        const pool = (TILES[k] && TILES[k].length) ? TILES[k] : fallbackPool
        const idx = ((x * 73856093) ^ (y * 19349663)) >>> 0
        const frame = pool[idx % pool.length]
        if (frame) g.drawImage(frame, x * TILE, y * TILE)
        const isAnim = (animSet && animSet.has(k)) || (WATER_TILE_RE.test(k) && TILES[k] && TILES[k].length > 1)
        if (isAnim) this.waterCoords.push([x, y, k])

        if (k === 'road') {
          g.fillStyle = 'rgba(72, 56, 38, 0.25)'
          if (y > 0 && tiles[(y - 1) * W + x] === 'grass') g.fillRect(x * TILE, y * TILE, TILE, 1)
          if (y < H - 1 && tiles[(y + 1) * W + x] === 'grass') g.fillRect(x * TILE, y * TILE + TILE - 1, TILE, 1)
          if (x > 0 && tiles[y * W + x - 1] === 'grass') g.fillRect(x * TILE, y * TILE, 1, TILE)
          if (x < W - 1 && tiles[y * W + x + 1] === 'grass') g.fillRect(x * TILE + TILE - 1, y * TILE, 1, TILE)
        }
        if (k !== 'water' && k !== 'shallow' && k !== 'pier' && k !== 'bridgeStone' && k !== 'boardwalk') {
          if (x < W - 1 && (tiles[y * W + x + 1] === 'water' || tiles[y * W + x + 1] === 'shallow')) {
            g.fillStyle = 'rgba(30, 38, 42, 0.35)'
            g.fillRect(x * TILE + TILE - 2, y * TILE, 2, TILE)
          }
        }
      }
    }
    this.tileCache = c
  }

  _seedBiomeParticles(map) {
    if (!map) return
    const label = `${map.area || ''} ${map.subLabel || ''}`
    const hints = new Set(Array.isArray(map.particles) ? map.particles : [])
    const isMarsh = hints.has('mist') || hints.has('fireflies') || map.biome === 'marsh' || map.region === 'marsh' || /沼|苇/.test(label)
    const isGreenMist = hints.has('greenMist') || map.ambient === 'eerie'
    const isDrip = hints.has('drip') || map.ambient === 'damp' || map.biome === 'cave'
    const isLake = map.region === 'lake' || map.biome === 'lake' || /静湖/.test(label)
    const isKiln = /灰窑|荒丘|废墟|遗迹/.test(label) || map.biome === 'ruins'
    const isDustyIndoor = hints.has('dust') || (map.indoor && (map.ambient === 'cool' || map.ambient === 'royal' || map.ambient === 'dim' || /堂|殿|厅|廊|堡|书|档/.test(label)))
    const isAutumnOut = !map.indoor && !isMarsh && !isLake && map.biome !== 'cave' && map.biome !== 'city'

    const pxW = map.W * TILE, pxH = map.H * TILE
    const add = (kind, fn) => {
      const slot = allocSlot(this.biomeParticles)
      if (!slot) return
      slot.kind = kind
      fn(slot)
    }

    if (isMarsh || isLake) {
      const n = isLake ? 14 : 14
      for (let i = 0; i < n; i++) {
        add(isLake ? 'moon' : 'firefly', (p) => {
          p.x = Math.random() * pxW; p.y = Math.random() * pxH
          p.vx = (Math.random() - 0.5) * 6; p.vy = (Math.random() - 0.5) * 5
          p.phase = Math.random() * Math.PI * 2; p.size = 1 + (i % 2)
        })
      }
      for (let i = 0; i < 6; i++) {
        add(isGreenMist ? 'greenMist' : 'mist', (p) => {
          p.x = Math.random() * pxW; p.y = Math.random() * pxH
          p.vx = 3 + Math.random() * 4; p.vy = 0
          p.w = 28 + Math.random() * 28; p.h = 7 + Math.random() * 5
          p.phase = Math.random() * Math.PI * 2
        })
      }
    } else if (isGreenMist) {
      for (let i = 0; i < 8; i++) {
        add('greenMist', (p) => {
          p.x = (2 + Math.random() * Math.max(4, map.W - 4)) * TILE
          p.y = (3 + Math.random() * Math.max(4, map.H - 5)) * TILE
          p.vx = 2 + Math.random() * 3; p.vy = -1.2
          p.w = 20 + Math.random() * 18; p.h = 6 + Math.random() * 4
          p.phase = Math.random() * Math.PI * 2
        })
      }
    }
    if (isDrip) {
      for (let i = 0; i < 6; i++) {
        add('drip', (p) => {
          p.x = (2 + Math.random() * Math.max(4, map.W - 4)) * TILE
          p.y = Math.random() * pxH
          p.vx = 0; p.vy = 22 + Math.random() * 16
          p.phase = Math.random() * Math.PI * 2; p.size = 1
        })
      }
    }
    if (isDustyIndoor) {
      for (let i = 0; i < 14; i++) {
        add('dust', (p) => {
          p.x = (2 + Math.random() * Math.max(4, map.W - 4)) * TILE
          p.y = (2 + Math.random() * Math.max(4, map.H - 4)) * TILE
          p.vx = (Math.random() - 0.5) * 2.2; p.vy = -0.6 - Math.random() * 1.2
          p.phase = Math.random() * Math.PI * 2; p.size = 1
        })
      }
    }
    if (isKiln) {
      for (let i = 0; i < 14; i++) {
        add('ash', (p) => {
          p.x = Math.random() * pxW; p.y = Math.random() * pxH
          p.vx = 3 + Math.random() * 4; p.vy = 4 + Math.random() * 5
          p.phase = Math.random() * Math.PI * 2; p.size = 1 + (i % 2)
        })
      }
    } else if (isAutumnOut) {
      for (let i = 0; i < 8; i++) {
        add('leaf', (p) => {
          p.x = Math.random() * pxW; p.y = Math.random() * pxH
          p.vx = 4 + Math.random() * 5; p.vy = 5 + Math.random() * 4
          p.phase = Math.random() * Math.PI * 2
          p.color = LEAF_COLORS[i % LEAF_COLORS.length]
        })
      }
    }
  }

  // ---- 氛围、镜头与舞台演出 API ----
  setAtmosphere({ timeOfDay, weather, mood, raining } = {}) {
    if (timeOfDay) this.atmosphere.timeOfDay = timeOfDay
    if (weather) {
      this.atmosphere.weather = weather
      this._raining = weather === 'rain' || weather === 'storm' || weather === 'drizzle'
    }
    if (mood !== undefined) this.atmosphere.mood = mood
    if (typeof raining === 'boolean') this.raining = raining
  }

  focusCameraOn(tx, ty, ms = 1600, { pulse = true } = {}) {
    const now = performance.now()
    this.camFocus = { tx, ty, startedAt: now, until: now + Math.max(200, ms), pulse }
  }

  clearCameraFocus() {
    this.camFocus = null
  }

  playTransition(label = '', style = 'fade', opts = {}) {
    if (this.transition?.resolve) {
      const prev = this.transition.resolve
      this.transition = null
      prev()
    }
    const speed = opts.speedMult ?? (this.lowOverhead ? 0.55 : 1)
    if (speed <= 0.05) {
      opts.onMidpoint?.()
      return Promise.resolve()
    }
    const isDoor = style === 'door'
    const isBlackout = style === 'blackout'
    const revealOnly = Boolean(opts.revealOnly || (!opts.onMidpoint && opts.immediateReveal))
    const closeMs = revealOnly ? 0 : Math.round((opts.closeMs ?? (isDoor ? 130 : isBlackout ? 420 : 220)) * speed)
    const holdMs = Math.round((opts.holdMs ?? (label ? (isDoor ? 140 : 480) : (isDoor ? 45 : 110))) * speed)
    const openMs = Math.round((opts.openMs ?? (isDoor ? 200 : isBlackout ? 480 : 320)) * speed)

    return new Promise((resolve) => {
      this.transition = {
        label: label || '',
        subtitle: opts.subtitle || '',
        style: style || 'fade',
        born: performance.now(),
        closeMs, holdMs, openMs,
        revealOnly,
        midpointFired: revealOnly,
        onMidpoint: opts.onMidpoint || null,
        resolve,
      }
      if (revealOnly && opts.onMidpoint) opts.onMidpoint()
    })
  }

  skipTransition() {
    if (!this.transition) return
    const tr = this.transition
    if (!tr.midpointFired) {
      tr.midpointFired = true
      tr.onMidpoint?.()
    }
    this.transition = null
    tr.resolve?.()
  }

  setCinematicMode(active, { mood = 'climax', bars = true } = {}) {
    this.cinematic.active = Boolean(active)
    if (mood) this.cinematic.mood = mood
    this.cinematic.bars = bars
  }

  setDangerLevel(level = 0) {
    this.dangerLevel = Math.max(0, Math.min(1, Number(level) || 0))
  }

  triggerLightning({ flashes = 2, intensity = 0.72 } = {}) {
    this.lightning = {
      born: performance.now(),
      flashes: Math.max(1, Math.min(3, flashes | 0)),
      intensity: Math.max(0.25, Math.min(1, intensity)),
    }
  }

  triggerCluePulse(color = '#f6d672', intensity = 0.65, dur = 950) {
    this.cluePulse = { color, born: performance.now(), dur, intensity }
  }

  triggerUnlockBurst(tx, ty, color = '#ffe082') {
    const slot = allocSlot(this.unlockRings)
    if (slot) {
      slot.tx = tx; slot.ty = ty; slot.color = color
      slot.born = performance.now(); slot.dur = 680
    }
    this.spawnSparkles(tx, ty - 0.3, color, this.lowOverhead ? 10 : 16)
    this.spawnSparkles(tx, ty - 0.3, '#ffffff', 5)
  }

  showItemSpotlight({ itemId, name, subtitle = '收入随身包袱', color = '#f6d672', durMs = 1900 } = {}) {
    if (!itemId && !name) return
    this.itemSpotlights.push({
      itemId, name: name || '', subtitle, color,
      born: performance.now(), dur: Math.max(600, durMs),
    })
    if (this.itemSpotlights.length > 2) this.itemSpotlights.shift()
  }

  showBanner({ kicker = '', title = '', subtitle = '', style = 'event', durMs = 2400 } = {}) {
    if (!title && !kicker) return
    this.banner = { kicker, title, subtitle, style, born: performance.now(), dur: Math.max(700, durMs) }
  }

  clearBanner() {
    this.banner = null
  }

  // ---- 原有演出 API（100% 向后兼容）----
  addFloat(tx, ty, text, color = '#f4d36c') {
    const slot = allocSlot(this.floats)
    if (!slot) return
    slot.tx = tx; slot.ty = ty; slot.text = text; slot.color = color
    slot.born = performance.now(); slot.dur = 2200
  }

  setSpeechBubble(id, text, ms = 2600) {
    const now = performance.now()
    this.bubbles.set(id, { text, born: now, until: now + ms })
  }

  setEmote(id, icon, ms = 1800) {
    const now = performance.now()
    this.emotes.set(id, { icon, born: now, until: now + ms })
  }

  addItemFlight(itemId, fx, fy, tx, ty, dur = 600) {
    this.itemFlights.push({ itemId, fx, fy, tx, ty, born: performance.now(), dur, trailAcc: 0 })
  }

  spawnSparkles(tx, ty, color = '#f6d672', count = 10) {
    const n = this.lowOverhead ? Math.max(4, Math.floor(count * 0.5)) : count
    for (let i = 0; i < n; i++) {
      const sp = allocSlot(this.sparkles)
      if (!sp) break
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5
      const spd = 12 + Math.random() * 18
      sp.x = tx * TILE; sp.y = ty * TILE
      sp.vx = Math.cos(a) * spd; sp.vy = Math.sin(a) * spd - 8
      sp.color = color; sp.age = 0; sp.life = 0.55 + Math.random() * 0.35
    }
  }

  startDiceRoll({ d1, d2, outcomeId, label, rollMs = 520, holdMs = 540 }) {
    this.diceAnim = { d1, d2, outcomeId, label, born: performance.now(), rollMs, holdMs }
  }

  setHighlightBeacon(tx, ty, ms = 2000, color = 'rgba(255, 224, 118, 0.9)') {
    this.beacon = { tx, ty, until: performance.now() + ms, color }
  }

  triggerShake(amp = 4) {
    this.shakeAmp = Math.max(this.shakeAmp, amp)
  }

  triggerDamageFlash(intensity = 0.55) {
    this.damageFlash = Math.max(this.damageFlash, intensity)
  }

  setClickRipple(tx, ty) {
    this.clickRipple = { tx, ty, born: performance.now(), dur: 520 }
  }

  screenToTile(sx, sy) {
    return { tx: (this.drawCamX + sx / this.zoom) / TILE, ty: (this.drawCamY + sy / this.zoom) / TILE }
  }

  tileToScreen(tx, ty) {
    return { x: (tx * TILE - this.drawCamX) * this.zoom, y: (ty * TILE - this.drawCamY) * this.zoom }
  }

  pickAt(sx, sy, actors) {
    const { tx, ty } = this.screenToTile(sx, sy)
    const BUILDINGS = Sprites.BUILDINGS
    let best = null
    for (const a of actors) {
      if (!a.visible) continue
      const dx = tx - a.tx, dy = ty - (a.ty - 0.35)
      const rad = a.id === 'item:boat' || a.id === 'item:old_zhou_cart' ? 1.45 : 0.95
      const d = Math.hypot(dx, dy)
      if (d < rad && (!best || d < best.d)) best = { type: 'actor', id: a.id, d }
    }
    if (best) return best

    for (const dr of this.map?.doors || []) {
      if (Math.hypot(tx - dr.tx, ty - dr.ty) < 1.3) return { type: 'door', door: dr }
    }
    for (const b of this.map?.buildings || []) {
      if (!b.doorTo) continue
      const sp = BUILDINGS[b.kind]
      if (!sp) continue
      const hw = sp.width / TILE / 2, hh = sp.height / TILE
      if (tx >= b.tx - hw && tx <= b.tx + hw && ty >= b.ty - hh && ty <= b.ty) {
        const dr = this.map.doors?.find((d) => d.to === b.doorTo)
        if (dr) return { type: 'door', door: dr }
      }
    }

    for (const ex of this.map?.exits || []) {
      if (Math.hypot(tx - ex.tx, ty - ex.ty) < 1.35) return { type: 'exit', exit: ex }
    }
    return { type: 'ground', tx, ty }
  }

  _resolveTargetGrade(map) {
    if (map.indoor) {
      if (map.ambient === 'dim' || map.biome === 'cave') return ATMO_GRADES.cave
      if (map.ambient === 'eerie') return ATMO_GRADES.eerie
      if (map.ambient === 'damp') return ATMO_GRADES.damp
      if (map.ambient === 'royal') return ATMO_GRADES.royal
      if (map.ambient === 'castle' || map.region === 'castle' || /堡|殿|厅|廊/.test(map.subLabel || '')) return ATMO_GRADES.castle
      if (map.ambient === 'cool') return [32, 54, 84, 0.14, 0.34]
      if (map.ambient === 'forge') return [92, 42, 18, 0.12, 0.34]
      return [54, 34, 18, 0.08, 0.30]
    }
    const label = `${map.area || ''} ${map.subLabel || ''}`
    if (this.atmosphere.timeOfDay === 'moonlight') return ATMO_GRADES.moonlight
    if (this.atmosphere.timeOfDay === 'night') return ATMO_GRADES.night
    if (this.atmosphere.timeOfDay === 'dusk') return ATMO_GRADES.dusk
    if (this.atmosphere.timeOfDay === 'dawn' || this.atmosphere.timeOfDay === 'morning') return ATMO_GRADES[this.atmosphere.timeOfDay]
    if (this.atmosphere.weather === 'storm') return ATMO_GRADES.storm
    if (map.biome === 'cave') return ATMO_GRADES.cave
    if (map.ambient === 'eerie') return ATMO_GRADES.eerie
    if (map.ambient === 'mist') return ATMO_GRADES.mist
    if (map.biome === 'marsh' || map.region === 'marsh' || /沼|苇/.test(label)) return ATMO_GRADES.marsh
    if (map.biome === 'castle' || map.region === 'castle' || /银冠堡/.test(label)) return ATMO_GRADES.castle
    if (map.timeOfDay && ATMO_GRADES[map.timeOfDay]) return ATMO_GRADES[map.timeOfDay]
    return ATMO_GRADES[this.atmosphere.timeOfDay] || ATMO_GRADES.overcast
  }

  _collectLights(map, now, minX, minY, maxX, maxY) {
    const out = this._lights
    out.length = 0
    const pushLight = (gx, gy, color, radius, intensity, flickerAmp, phase) => {
      if (gx + radius < minX || gx - radius > maxX || gy + radius < minY || gy - radius > maxY) return
      const flick = flickerAmp > 0
        ? 1 + (Math.sin(now * 0.011 + phase) * 0.65 + Math.sin(now * 0.029 + phase * 1.7) * 0.35) * flickerAmp
        : 1
      out.push({
        gx, gy,
        r: color[0], g: color[1], b: color[2],
        radius: radius * flick,
        intensity: intensity * (0.92 + 0.08 * flick),
      })
    }

    const explicit = map.lights || map.lightAnchors
    if (explicit?.length) {
      for (let i = 0; i < explicit.length; i++) {
        const l = explicit[i]
        const def = LIGHT_KIND_DEFAULTS[l.kind] || LIGHT_KIND_DEFAULTS.lantern
        const color = l.color ? parseColorRgb(l.color) : def.color
        const radius = l.radius ? (l.radius <= 8 ? l.radius * TILE : l.radius) : def.radius
        const intensity = l.intensity ?? def.intensity
        const flicker = l.flicker === true ? def.flicker : (typeof l.flicker === 'number' ? l.flicker : (l.flicker === false ? 0 : def.flicker))
        pushLight(l.tx * TILE, l.ty * TILE - (l.offsetY ?? 6), color, radius, intensity, flicker, l.tx * 1.9 + l.ty * 1.3)
      }
    }

    for (const pr of map.props || []) {
      const def = LIGHT_KIND_DEFAULTS[pr.kind]
      if (!pr.glow && !pr.light && !def) continue
      // 若 map.lights 已在同点登记光源，避免重复叠爆亮度
      if (explicit?.length && explicit.some((l) => Math.abs(l.tx - pr.tx) < 0.6 && Math.abs(l.ty - pr.ty) < 0.6)) continue
      const base = def || LIGHT_KIND_DEFAULTS.lantern
      const color = pr.lightColor ? parseColorRgb(pr.lightColor) : base.color
      const radius = pr.lightRadius || base.radius
      const intensity = pr.lightIntensity ?? base.intensity
      const flicker = pr.flicker ?? base.flicker
      pushLight(pr.tx * TILE, pr.ty * TILE - 7, color, radius, intensity, flicker, pr.tx * 2.1 + pr.ty * 1.7)
    }
    return out
  }

  render(now, dt, state) {
    // 后台标签页暂停绘制（同时保证转场承诺仍按时兑现，永不卡死）
    if (typeof document !== 'undefined' && document.hidden) {
      if (this.transition) {
        const tr = this.transition
        if (now - tr.born >= tr.closeMs + tr.holdMs + tr.openMs) this.skipTransition()
      }
      return
    }

    const { map } = this
    if (!map || !this.tileCache) return
    const { hero, actors, nearestId, activeId, currentLoc, met, walkPath, director, doorOccupancy } = state
    const ctx = this.ctx
    const TILES = Sprites.TILES
    const BUILDINGS = Sprites.BUILDINGS
    const PROPS = Sprites.PROPS
    const DICE_SPRITES = Sprites.DICE_SPRITES
    const charSprite = Sprites.charSprite
    const itemSprite = Sprites.itemSprite

    const viewW = this.cssW / this.zoom
    const viewH = this.cssH / this.zoom
    const mapPxW = map.W * TILE
    const mapPxH = map.H * TILE

    // 平滑色阶过渡
    const targetGrade = this._resolveTargetGrade(map)
    const gK = Math.min(1, dt * 3.2)
    for (let i = 0; i < 5; i++) this._gradeCur[i] += (targetGrade[i] - this._gradeCur[i]) * gK

    // 宽银幕平滑过渡
    const cineTarget = this.cinematic.active ? 1 : 0
    this.cinematic.progress += (cineTarget - this.cinematic.progress) * Math.min(1, dt * 4.5)
    if (Math.abs(this.cinematic.progress - cineTarget) < 0.004) this.cinematic.progress = cineTarget

    // 镜头追踪（支持演出焦点平移 + 缩放瞬时落位）
    if (this.camFocus && this.camFocus.until < now) this.camFocus = null
    const clampCenter = (val, mapLen, viewLen) => {
      if (mapLen <= viewLen) return mapLen / 2
      return Math.max(viewLen / 2, Math.min(mapLen - viewLen / 2, val))
    }
    const targetTX = this.camFocus ? this.camFocus.tx : hero.tx
    const targetTY = this.camFocus ? this.camFocus.ty : hero.ty
    const goalCX = clampCenter(targetTX * TILE, mapPxW, viewW)
    const goalCY = clampCenter(targetTY * TILE, mapPxH, viewH)
    if (!this.camInit || this.camSnap) {
      this.camCX = goalCX; this.camCY = goalCY
      this.camInit = true; this.camSnap = false
    } else {
      const k = Math.min(1, dt * (this.camFocus ? 5.2 : 10))
      this.camCX = clampCenter(this.camCX + (goalCX - this.camCX) * k, mapPxW, viewW)
      this.camCY = clampCenter(this.camCY + (goalCY - this.camCY) * k, mapPxH, viewH)
    }

    // 震屏衰减（对齐物理像素，静止后零偏移）
    let shakeX = 0, shakeY = 0
    if (this.shakeAmp > 0.12) {
      shakeX = (Math.random() - 0.5) * 2 * this.shakeAmp
      shakeY = (Math.random() - 0.5) * 2 * this.shakeAmp
      this.shakeAmp *= Math.pow(0.04, dt)
    } else {
      this.shakeAmp = 0
    }

    const pxScale = this.zoom * this.dpr
    const rawCamX = this.camCX - viewW / 2 + shakeX / this.zoom
    const rawCamY = this.camCY - viewH / 2 + shakeY / this.zoom
    const camX = Math.round(rawCamX * pxScale) / pxScale
    const camY = Math.round(rawCamY * pxScale) / pxScale
    this.drawCamX = camX
    this.drawCamY = camY

    // 可见世界像素矩形（严格视口裁剪边界）
    const visMinX = camX - 24
    const visMinY = camY - 24
    const visMaxX = camX + viewW + 24
    const visMaxY = camY + viewH + 24

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.fillStyle = map.indoor ? '#111116' : '#15181c'
    ctx.fillRect(0, 0, this.cssW, this.cssH)

    // ==================== 1. 像素世界层 ====================
    ctx.save()
    ctx.scale(this.zoom, this.zoom)
    ctx.translate(-camX, -camY)
    ctx.imageSmoothingEnabled = false

    // 离屏地面图块仅拷贝当前视口裁剪区域
    const srcX = Math.max(0, Math.floor(camX))
    const srcY = Math.max(0, Math.floor(camY))
    const srcEndX = Math.min(mapPxW, Math.ceil(camX + viewW) + 1)
    const srcEndY = Math.min(mapPxH, Math.ceil(camY + viewH) + 1)
    if (srcEndX > srcX && srcEndY > srcY) {
      ctx.drawImage(this.tileCache, srcX, srcY, srcEndX - srcX, srcEndY - srcY, srcX, srcY, srcEndX - srcX, srcEndY - srcY)
    }

    // 动态水波（仅绘视口内可见水格）
    const waterFrame = Math.floor(now / 520)
    const isMoonWater = !this.lowOverhead && (this.atmosphere.timeOfDay === 'moonlight' || map.region === 'lake' || /静湖/.test(map.area || ''))
    for (let i = 0; i < this.waterCoords.length; i++) {
      const [wx, wy, kind] = this.waterCoords[i]
      const px = wx * TILE, py = wy * TILE
      if (px + TILE < visMinX || px > visMaxX || py + TILE < visMinY || py > visMaxY) continue
      const pool = TILES[kind]
      if (pool && pool.length) ctx.drawImage(pool[waterFrame % pool.length], px, py)
      if (isMoonWater && (i % 3 === 0)) {
        const wave = Math.sin(now * 0.0035 + wx * 1.7 + wy * 2.3)
        if (wave > 0.65) {
          ctx.fillStyle = 'rgba(210, 232, 255, 0.34)'
          ctx.fillRect(px + ((i * 5) % 12) + 1, py + ((i * 7) % 12) + 2, 3, 1)
        }
      }
    }

    // 室外雨滴落地水花（池化）
    const weather = this.atmosphere.weather
    const isStorm = weather === 'storm'
    const isOutdoorRain = (this._raining || weather === 'rain' || weather === 'storm' || weather === 'drizzle')
      && !map.indoor && map.biome !== 'cave'
    if (isOutdoorRain && !this.lowOverhead) {
      const spawnRate = isStorm ? 24 : weather === 'drizzle' ? 6 : 13
      if (Math.random() < dt * spawnRate) {
        const rx = Math.max(1, Math.min(map.W - 2, Math.floor(hero.tx + (Math.random() - 0.5) * 18)))
        const ry = Math.max(1, Math.min(map.H - 2, Math.floor(hero.ty + (Math.random() - 0.5) * 14)))
        if (!map.solid[ry * map.W + rx] || WATER_TILE_RE.test(map.tiles[ry * map.W + rx] || '')) {
          const sp = allocSlot(this.splashes)
          if (sp) {
            sp.x = (rx + Math.random()) * TILE
            sp.y = (ry + Math.random()) * TILE
            sp.age = 0; sp.life = isStorm ? 0.3 : 0.36
          }
        }
      }
    }
    ctx.lineWidth = 1
    for (let i = 0; i < this.splashes.length; i++) {
      const sp = this.splashes[i]
      if (!sp.active) continue
      sp.age += dt
      if (sp.age >= sp.life) { sp.active = false; continue }
      if (sp.x < visMinX || sp.x > visMaxX || sp.y < visMinY || sp.y > visMaxY) continue
      const p = sp.age / sp.life
      ctx.strokeStyle = `rgba(196, 218, 228, ${((1 - p) * (isStorm ? 0.56 : 0.42)).toFixed(2)})`
      ctx.beginPath()
      ctx.ellipse(sp.x, sp.y, 1 + p * 3.4, 0.6 + p * 1.7, 0, 0, Math.PI * 2)
      ctx.stroke()
    }

    // 礼拜堂 / 城堡 / 神庙高窗斜光柱（支持 @art-maps map.windows 与 map.sunbeams）
    const winBeams = map.windows || map.sunbeams || (map.indoor && map.ambient === 'cool' ? [{ tx: 4.2, ty: 3 }, { tx: 10.6, ty: 3 }] : null)
    if (winBeams?.length && !this.lowOverhead) {
      const isSunny = this.atmosphere.timeOfDay === 'day' || this.atmosphere.timeOfDay === 'morning' || this.atmosphere.timeOfDay === 'clear'
      for (let i = 0; i < winBeams.length; i++) {
        const bm = winBeams[i]
        const bx = bm.tx * TILE, by = (bm.ty ?? 3) * TILE
        const bw = (bm.w && bm.w <= 6 ? bm.w * TILE : bm.w) || 22
        const bh = bm.h ?? 104
        if (bx + bw + 24 < visMinX || bx - bw > visMaxX || by + bh < visMinY || by > visMaxY) continue
        if (bm.tint) {
          const [tr, tg, tb] = parseColorRgb(bm.tint)
          ctx.fillStyle = `rgba(${tr},${tg},${tb},0.11)`
        } else {
          ctx.fillStyle = isSunny ? 'rgba(255, 232, 178, 0.11)' : 'rgba(176, 206, 232, 0.085)'
        }
        ctx.beginPath()
        ctx.moveTo(bx - bw / 2, by)
        ctx.lineTo(bx + bw / 2, by)
        ctx.lineTo(bx + bw / 2 + 16, by + bh)
        ctx.lineTo(bx - bw / 2 + 16, by + bh)
        ctx.closePath()
        ctx.fill()
      }
    }

    // 门口微光脉冲提示
    for (const dr of map.doors || []) {
      const dx = dr.tx * TILE, dy = dr.ty * TILE
      if (dx + 16 < visMinX || dx - 16 > visMaxX || dy + 16 < visMinY || dy - 16 > visMaxY) continue
      const pulse = 0.45 + 0.35 * Math.sin(now * 0.005)
      const hot = this.hoveredDoor === dr
      ctx.fillStyle = hot ? 'rgba(255, 226, 130, 0.52)' : `rgba(240, 198, 96, ${(0.22 * pulse).toFixed(2)})`
      ctx.fillRect(Math.round(dx - 8), Math.round(dy - 4), 16, 8)
    }

    // 目标信标 / 镜头焦点环
    if (this.beacon) {
      if (this.beacon.until < now) this.beacon = null
      else {
        const r = 6 + Math.sin(now * 0.012) * 3
        ctx.strokeStyle = this.beacon.color || 'rgba(255, 224, 118, 0.9)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(this.beacon.tx * TILE, this.beacon.ty * TILE - 4, r, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    if (this.camFocus?.pulse) {
      const r = 8 + Math.sin(now * 0.01) * 3.5
      ctx.strokeStyle = 'rgba(255, 228, 146, 0.65)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(this.camFocus.tx * TILE, this.camFocus.ty * TILE - 4, r, 0, Math.PI * 2)
      ctx.stroke()
    }

    // 寻路落点与点击波纹
    if (walkPath?.length) {
      const [gx, gy] = walkPath[walkPath.length - 1]
      ctx.fillStyle = 'rgba(246, 218, 126, 0.6)'
      ctx.fillRect(Math.round(gx * TILE - 2), Math.round(gy * TILE - 1), 4, 2)
      ctx.fillRect(Math.round(gx * TILE - 1), Math.round(gy * TILE - 2), 2, 4)
    }
    if (this.clickRipple) {
      const p = (now - this.clickRipple.born) / this.clickRipple.dur
      if (p >= 1) this.clickRipple = null
      else {
        ctx.strokeStyle = `rgba(246, 218, 126, ${(1 - p) * 0.85})`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(this.clickRipple.tx * TILE, this.clickRipple.ty * TILE, 2 + p * 8, 0, Math.PI * 2)
        ctx.stroke()
      }
    }

    // Y 轴排序渲染队列（视口裁剪 + 数组复用）
    const drawables = this._drawables
    drawables.length = 0
    const fireFrame = Math.floor(now / 210) % 2

    for (const b of map.buildings || []) {
      const sp = BUILDINGS[b.kind]
      if (!sp) continue
      const bx = b.tx * TILE, by = b.ty * TILE
      if (bx + sp.width * 0.5 < visMinX || bx - sp.width * 0.5 > visMaxX || by < visMinY || by - sp.height > visMaxY) continue
      drawables.push({
        y: by,
        kind: 0,
        sp,
        x: Math.round(bx - sp.width / 2),
        py: Math.round(by - sp.height),
      })
    }

    for (const pr of map.props || []) {
      const sp = pr.animated ? (PROPS[`${pr.kind}${fireFrame}`] ?? PROPS[pr.kind]) : PROPS[pr.kind]
      if (!sp) continue
      const px = pr.tx * TILE, py = pr.ty * TILE
      if (px + sp.width * 0.5 < visMinX || px - sp.width * 0.5 > visMaxX || py + 4 < visMinY || py - sp.height > visMaxY) continue
      drawables.push({
        y: py,
        kind: 0,
        sp,
        x: Math.round(px - sp.width / 2),
        py: Math.round(py - sp.height + 2),
      })
    }

    for (const a of actors) {
      if (!a.visible) continue
      const ax = a.tx * TILE, ay = a.ty * TILE
      if (ax + 24 < visMinX || ax - 24 > visMaxX || ay + 16 < visMinY || ay - 36 > visMaxY) continue
      drawables.push({ y: ay, kind: 1, actor: a })
    }

    drawables.push({ y: hero.ty * TILE + 0.1, kind: 2 })
    drawables.sort((a, b) => a.y - b.y)

    for (let i = 0; i < drawables.length; i++) {
      const d = drawables[i]
      if (d.kind === 0) {
        ctx.drawImage(d.sp, d.x, d.py)
      } else if (d.kind === 1) {
        const a = d.actor
        const isHighlight = a.id === nearestId || a.id === activeId || a.id === this.hoveredId
        const isBoat = a.id === 'item:boat'
        const bob = isBoat ? Math.sin(now * 0.0025) * 1.1 : 0
        const actOff = director ? director.getVisualOffset(a.id, now) : null
        const offX = actOff ? actOff.ox : 0
        const offY = actOff ? actOff.oy : 0
        const alpha = actOff ? (actOff.alpha ?? 1) : 1
        const phase = (hashStr(a.id) % 628) / 100
        const idleBreathe = a.isChar && !a.stepping ? (Math.sin(now * 0.0032 + phase) > 0.65 ? -0.5 : 0) : 0

        let drawDir = a.dir || 'down'
        if (a.isChar && a.id === activeId && !a.stepping) {
          const dx = hero.tx - a.tx, dy = hero.ty - a.ty
          drawDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')
        } else if (a.isChar && !a.stepping && a.id !== nearestId && !this.bubbles.has(a.id) && !(director?.busy)) {
          const glanceCycle = Math.floor((now / 3600) + phase) % 7
          if (glanceCycle === 0) drawDir = 'left'
          else if (glanceCycle === 3) drawDir = 'right'
        }

        const px = Math.round(a.tx * TILE + offX)
        const py = Math.round(a.ty * TILE + bob)
        if (alpha < 0.99) { ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, alpha)) }
        if (!isBoat) {
          ctx.fillStyle = 'rgba(18, 16, 22, 0.34)'
          ctx.fillRect(px - 5, py - 2, 10, 3)
        }
        if (isHighlight) {
          const pulse = 0.65 + 0.35 * Math.sin(now * 0.007)
          ctx.strokeStyle = a.id === activeId ? `rgba(250, 214, 112, ${pulse})` : `rgba(244, 224, 148, ${0.88 * pulse})`
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.ellipse(px, py - 1, isBoat ? 18 : 8, isBoat ? 7 : 4, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
        if (a.isChar) {
          const step = a.stepping ? (Math.floor(now / 150) % 2) + 1 : 0
          const sp = charSprite(a.id, drawDir, step)
          if (sp) ctx.drawImage(sp, Math.round(px - sp.width / 2), Math.round(py - sp.height + 2 + offY + idleBreathe))
          if (!met.has(a.id) && a.id !== activeId && !this.bubbles.has(a.id)) {
            const dotY = py - (sp?.height || 20) - 2 + Math.round(Math.sin(now * 0.005 + phase) * 1)
            ctx.fillStyle = '#1b181d'; ctx.fillRect(px - 2, dotY - 1, 4, 4)
            ctx.fillStyle = '#f2c85b'; ctx.fillRect(px - 1, dotY, 2, 2)
          }
        } else {
          const sp = itemSprite(a.id)
          if (sp) ctx.drawImage(sp, Math.round(px - sp.width / 2), Math.round(py - sp.height + 2 + offY))
        }
        if (alpha < 0.99) ctx.restore()
      } else {
        // 主角
        const heroOff = director ? director.getVisualOffset('player', now) : null
        const px = Math.round(hero.tx * TILE + (heroOff ? heroOff.ox : 0))
        const py = Math.round(hero.ty * TILE)
        ctx.fillStyle = 'rgba(18, 16, 22, 0.38)'
        ctx.fillRect(px - 5, py - 2, 10, 3)
        ctx.strokeStyle = 'rgba(232, 184, 90, 0.58)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.ellipse(px, py - 1, 7, 3.5, 0, 0, Math.PI * 2)
        ctx.stroke()
        const step = hero.moving ? (Math.floor(hero.walkDist * 4.5) % 2) + 1 : 0
        const sp = charSprite('player', hero.dir, step)
        if (sp) ctx.drawImage(sp, Math.round(px - sp.width / 2), Math.round(py - sp.height + 2 + (heroOff ? heroOff.oy : 0)))
      }
    }

    // 物品飞递抛物线（带星尘拖尾）
    for (let i = this.itemFlights.length - 1; i >= 0; i--) {
      const f = this.itemFlights[i]
      const p = (now - f.born) / f.dur
      if (p >= 1) { this.itemFlights.splice(i, 1); continue }
      const x = (f.fx + (f.tx - f.fx) * p) * TILE
      const y = (f.fy + (f.ty - f.fy) * p) * TILE - Math.sin(p * Math.PI) * 20
      f.trailAcc += dt
      if (!this.lowOverhead && f.trailAcc > 0.05) {
        f.trailAcc = 0
        const sp = allocSlot(this.sparkles)
        if (sp) { sp.x = x; sp.y = y; sp.vx = (Math.random() - 0.5) * 6; sp.vy = 4 + Math.random() * 5; sp.color = '#ffe588'; sp.age = 0; sp.life = 0.3 }
      }
      const sp = itemSprite(f.itemId)
      ctx.fillStyle = 'rgba(255, 226, 128, 0.44)'
      ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill()
      if (sp) ctx.drawImage(sp, Math.round(x - sp.width / 2), Math.round(y - sp.height / 2))
    }

    // 开锁 / 破封星环（池化）
    for (let i = 0; i < this.unlockRings.length; i++) {
      const ur = this.unlockRings[i]
      if (!ur.active) continue
      const p = (now - ur.born) / ur.dur
      if (p >= 1) { ur.active = false; continue }
      const ux = ur.tx * TILE, uy = ur.ty * TILE - 5
      ctx.save()
      ctx.globalAlpha = Math.max(0, 1 - p)
      ctx.strokeStyle = ur.color; ctx.lineWidth = 1.5
      ctx.beginPath(); ctx.arc(ux, uy, 3 + p * 22, 0, Math.PI * 2); ctx.stroke()
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1
      ctx.beginPath(); ctx.arc(ux, uy, 1 + p * 14, 0, Math.PI * 2); ctx.stroke()
      ctx.restore()
    }

    // 烟囱炊烟（池化）
    if (!this.lowOverhead && map.smokeSpots?.length && Math.random() < dt * 2.2) {
      const [sx, sy] = map.smokeSpots[Math.floor(Math.random() * map.smokeSpots.length)]
      const s = allocSlot(this.smokes)
      if (s) { s.x = sx * TILE; s.y = sy * TILE; s.vx = 3 + Math.random() * 2; s.age = 0; s.life = 2.4 + Math.random() * 1.1 }
    }
    for (let i = 0; i < this.smokes.length; i++) {
      const s = this.smokes[i]
      if (!s.active) continue
      s.age += dt
      if (s.age >= s.life) { s.active = false; continue }
      s.x += s.vx * dt; s.y -= 7 * dt
      if (s.x < visMinX || s.x > visMaxX || s.y < visMinY || s.y > visMaxY) continue
      const sz = 2 + Math.floor((s.age / s.life) * 3)
      ctx.fillStyle = `rgba(232, 226, 212, ${((1 - s.age / s.life) * 0.4).toFixed(2)})`
      ctx.fillRect(Math.round(s.x), Math.round(s.y), sz, sz)
    }

    // 锻炉 / 火盆 / 火把火星（池化）
    const sparkSources = map.sparkSpots?.length ? map.sparkSpots
      : map.emberSpots?.length ? map.emberSpots
      : this._autoEmberSpots
    if (!this.lowOverhead && sparkSources.length) {
      const rate = map.ambient === 'forge' ? 9 : map.indoor ? 3.2 : 2.4
      if (Math.random() < dt * rate) {
        const [sx, sy] = sparkSources[Math.floor(Math.random() * sparkSources.length)]
        const p = allocSlot(this.sparks)
        if (p) {
          const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7
          const spd = (map.ambient === 'forge' ? 14 : 7) + Math.random() * 14
          p.x = sx * TILE; p.y = sy * TILE
          p.vx = Math.cos(ang) * spd; p.vy = Math.sin(ang) * spd
          p.age = 0; p.life = 0.42 + Math.random() * 0.38
        }
      }
    }
    for (let i = 0; i < this.sparks.length; i++) {
      const p = this.sparks[i]
      if (!p.active) continue
      p.age += dt
      if (p.age >= p.life) { p.active = false; continue }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (map.ambient === 'forge' ? 30 : 10) * dt
      if (p.x < visMinX || p.x > visMaxX || p.y < visMinY || p.y > visMaxY) continue
      ctx.fillStyle = p.age / p.life < 0.5 ? '#ffe680' : '#f07828'
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1)
    }

    // 地貌环境粒子（池化 + 视口裁剪 + 低开销降载）
    if (!this.lowOverhead) {
      this._renderBiomeParticles(ctx, dt, now, mapPxW, mapPxH, visMinX, visMinY, visMaxX, visMaxY)
    }

    // 拾取 / 灵光 / 回血星粒（池化）
    for (let i = 0; i < this.sparkles.length; i++) {
      const sp = this.sparkles[i]
      if (!sp.active) continue
      sp.age += dt
      if (sp.age >= sp.life) { sp.active = false; continue }
      sp.x += sp.vx * dt; sp.y += sp.vy * dt
      if (sp.x < visMinX || sp.x > visMaxX || sp.y < visMinY || sp.y > visMaxY) continue
      ctx.fillStyle = sp.color
      ctx.globalAlpha = Math.max(0, 1 - sp.age / sp.life)
      ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 2, 2)
    }
    ctx.globalAlpha = 1

    // 动态光源晕（使用离屏缓存径向贴图 + 视口裁剪，零 createRadialGradient）
    const lights = this._collectLights(map, now, visMinX, visMinY, visMaxX, visMaxY)
    if (lights.length) {
      const darkBoost = (this.atmosphere.timeOfDay === 'night' || this.atmosphere.timeOfDay === 'dusk' || map.indoor) ? 1.22 : 1.0
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i]
        const sp = this._getLightSprite(l.r, l.g, l.b)
        if (!sp) continue
        ctx.globalAlpha = Math.min(0.62, l.intensity * darkBoost)
        ctx.drawImage(sp, l.gx - l.radius, l.gy - l.radius, l.radius * 2, l.radius * 2)
      }
      ctx.restore()
    }

    ctx.restore() // 结束像素世界坐标变换

    // ==================== 2. 屏幕清晰氛围与演出层 ====================
    const [gr, gg, gb, ga, va] = this._gradeCur
    if (ga > 0.01) {
      ctx.fillStyle = `rgba(${Math.round(gr)},${Math.round(gg)},${Math.round(gb)},${ga.toFixed(3)})`
      ctx.fillRect(0, 0, this.cssW, this.cssH)
    }
    if (va > 0.02 && this._vigDark) {
      ctx.save()
      ctx.globalAlpha = va
      ctx.drawImage(this._vigDark, 0, 0, this.cssW, this.cssH)
      ctx.restore()
    }

    // 室外雨幕（低开销模式自动减半雨丝）
    if (isOutdoorRain) {
      const baseCount = isStorm ? this.rainDrops.length : weather === 'drizzle' ? 24 : 42
      const count = this.lowOverhead ? Math.ceil(baseCount * 0.45) : baseCount
      const windX = isStorm ? 0.34 : 0.14
      const spdMult = isStorm ? 1.45 : weather === 'drizzle' ? 0.78 : 1.0
      ctx.strokeStyle = isStorm ? 'rgba(204, 224, 240, 0.32)' : 'rgba(186, 206, 218, 0.22)'
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let i = 0; i < count; i++) {
        const drop = this.rainDrops[i]
        drop.y += drop.spd * spdMult * dt
        drop.x -= drop.spd * spdMult * dt * windX
        if (drop.y > 1) { drop.y -= 1; drop.x = Math.random() }
        if (drop.x < 0) drop.x += 1
        const rx = drop.x * this.cssW, ry = drop.y * this.cssH
        const len = drop.len * (isStorm ? 1.35 : 1)
        ctx.moveTo(rx, ry)
        ctx.lineTo(rx - (isStorm ? 5 : 2), ry + len)
      }
      ctx.stroke()
    }

    // 暴风雨闪电瞬闪
    if (this.lightning) {
      const age = now - this.lightning.born
      const total = this.lightning.flashes === 1 ? 260 : 540
      if (age >= total) {
        this.lightning = null
      } else {
        let a = 0
        if (age < 130) a = (1 - age / 130) * this.lightning.intensity
        else if (this.lightning.flashes >= 2 && age >= 190 && age < 430) {
          a = (1 - (age - 190) / 240) * this.lightning.intensity * 0.82
        }
        if (a > 0.01) {
          ctx.fillStyle = `rgba(222, 238, 255, ${a.toFixed(3)})`
          ctx.fillRect(0, 0, this.cssW, this.cssH)
        }
      }
    }

    // 灵光一闪 / 线索共鸣金光脉冲（使用缓存暗角贴图 + 扩展金环）
    if (this.cluePulse) {
      const p = (now - this.cluePulse.born) / this.cluePulse.dur
      if (p >= 1) {
        this.cluePulse = null
      } else {
        const a = Math.sin(p * Math.PI) * this.cluePulse.intensity
        if (this._vigClue) {
          ctx.save()
          ctx.globalAlpha = a * 0.42
          ctx.drawImage(this._vigClue, 0, 0, this.cssW, this.cssH)
          ctx.restore()
        }
        ctx.save()
        ctx.strokeStyle = this.cluePulse.color
        ctx.globalAlpha = a * 0.55
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(this.cssW / 2, this.cssH / 2, 24 + p * Math.min(this.cssW, this.cssH) * 0.48, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }
    }

    // 持续低血险境红晕（心跳脉冲，使用缓存暗角贴图）
    if (this.dangerLevel > 0.02 && this._vigDanger) {
      const beat = 0.55 + 0.45 * Math.sin(now * 0.0055)
      ctx.save()
      ctx.globalAlpha = this.dangerLevel * 0.38 * beat
      ctx.drawImage(this._vigDanger, 0, 0, this.cssW, this.cssH)
      ctx.restore()
    }

    // 受伤红晕瞬闪
    if (this.damageFlash > 0.01) {
      ctx.fillStyle = `rgba(214, 56, 46, ${this.damageFlash.toFixed(2)})`
      ctx.fillRect(0, 0, this.cssW, this.cssH)
      this.damageFlash *= Math.pow(0.03, dt)
    }

    // ---- 防重叠标签区（复用 _placed 数组）----
    const placed = this._placed
    placed.length = 0
    placed.push(
      { x: 0, y: 0, w: 350, h: 52 },
      { x: this.cssW - 230, y: 0, w: 230, h: 52 },
      { x: 0, y: this.cssH - 42, w: 460, h: 42 },
      { x: this.cssW - 210, y: this.cssH - 172, w: 210, h: 172 },
    )
    const overlaps = (a, b) => !(a.x + a.w + 3 < b.x || b.x + b.w + 3 < a.x || a.y + a.h + 2 < b.y || b.y + b.h + 2 < a.y)
    const placeBox = (cx, cy, w, h, minY = 12, maxY = this.cssH - 12) => {
      const x = Math.max(8, Math.min(this.cssW - w - 8, Math.round(cx - w / 2)))
      const baseY = Math.max(minY, Math.min(maxY - h, Math.round(cy - h / 2)))
      const offsets = [0, 21, -21, 42, -42]
      for (let oi = 0; oi < offsets.length; oi++) {
        const y = baseY + offsets[oi]
        if (y < minY || y + h > maxY) continue
        const box = { x, y, w, h }
        let hit = false
        for (let pi = 0; pi < placed.length; pi++) {
          if (overlaps(box, placed[pi])) { hit = true; break }
        }
        if (!hit) { placed.push(box); return box }
      }
      const box = { x, y: baseY, w, h }
      placed.push(box)
      return box
    }

    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'

    // 1. 角色与物件名字牌（复用 _sortedActors）
    const sortedActors = this._sortedActors
    sortedActors.length = 0
    for (let i = 0; i < actors.length; i++) {
      if (actors[i].visible) sortedActors.push(actors[i])
    }
    sortedActors.sort((a, b) => {
      const sa = a.id === activeId ? 3 : a.id === nearestId ? 2 : a.id === this.hoveredId ? 1 : 0
      const sb = b.id === activeId ? 3 : b.id === nearestId ? 2 : b.id === this.hoveredId ? 1 : 0
      return sb - sa || a.ty - b.ty
    })
    for (let i = 0; i < sortedActors.length; i++) {
      const a = sortedActors[i]
      const isNear = a.id === nearestId, isAct = a.id === activeId, isHov = a.id === this.hoveredId
      const d = Math.hypot(a.tx - hero.tx, a.ty - hero.ty)
      if (!a.isChar && !isNear && !isAct && !isHov && d > 5.0) continue
      const pos = this.tileToScreen(a.tx, a.ty + 0.58)
      if (pos.x < -40 || pos.x > this.cssW + 40 || pos.y < 14 || pos.y > this.cssH - 14) continue
      const full = (isNear && !activeId ? '[E] ' : '') + a.name
      ctx.font = (isNear || isAct || isHov) ? '600 12px "Microsoft YaHei", "PingFang SC", sans-serif' : '500 11px "Microsoft YaHei", "PingFang SC", sans-serif'
      const tw = Math.ceil(ctx.measureText(full).width) + 12
      const box = placeBox(pos.x, pos.y, tw, 19)
      const alpha = (isNear || isAct || isHov) ? 0.92 : d > 11 ? 0.55 : 0.78
      ctx.fillStyle = isAct ? 'rgba(68, 52, 26, 0.94)' : `rgba(18, 18, 23, ${alpha})`
      ctx.fillRect(box.x, box.y, box.w, box.h)
      if (isNear || isAct || isHov) {
        ctx.strokeStyle = '#e8bd63'; ctx.lineWidth = 1; ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1)
      }
      ctx.fillStyle = isNear || isAct ? '#ffe49e' : a.isChar ? '#ece5d4' : '#b9d4c4'
      ctx.fillText(full, box.x + box.w / 2, box.y + box.h / 2 + 0.5)
    }

    // 2. 推门入口 / 室内出门标牌
    for (const dr of map.doors || []) {
      const pos = this.tileToScreen(dr.tx, dr.exitIndoor ? dr.ty + 0.65 : dr.ty - 0.5)
      if (pos.x < -40 || pos.x > this.cssW + 40 || pos.y < 14 || pos.y > this.cssH - 14) continue
      const hot = this.hoveredDoor === dr || Math.hypot(hero.tx - dr.tx, hero.ty - dr.ty) < 2.0
      const insideWho = !dr.exitIndoor && doorOccupancy?.get(dr.to)
      const text = insideWho?.length ? `${dr.label} (${insideWho.length}人)` : dr.label
      ctx.font = '600 11.5px "Microsoft YaHei", "PingFang SC", sans-serif'
      const tw = Math.ceil(ctx.measureText(text).width) + 16
      const box = placeBox(pos.x, pos.y, tw, 20, 54)
      ctx.fillStyle = hot ? 'rgba(72, 54, 24, 0.94)' : 'rgba(26, 24, 22, 0.84)'
      ctx.fillRect(box.x, box.y, box.w, box.h)
      ctx.strokeStyle = hot ? '#ffd878' : '#b88f46'
      ctx.lineWidth = 1; ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1)
      ctx.fillStyle = hot ? '#fff2c2' : '#f2d38a'
      ctx.fillText(text, box.x + box.w / 2, box.y + box.h / 2 + 0.5)
    }

    // 3. 跨区出口路牌
    for (const ex of map.exits || []) {
      const pos = this.tileToScreen(ex.tx, ex.ty - 1.2)
      if (pos.x < -30 || pos.x > this.cssW + 30 || pos.y < 14 || pos.y > this.cssH - 14) continue
      const hot = this.hoveredExit === ex
      ctx.font = '600 11px "Microsoft YaHei", "PingFang SC", sans-serif'
      const text = `▸ ${ex.label}`
      const tw = Math.ceil(ctx.measureText(text).width) + 14
      const box = placeBox(pos.x, pos.y, tw, 20)
      ctx.fillStyle = hot ? 'rgba(64, 52, 30, 0.92)' : 'rgba(24, 28, 34, 0.8)'
      ctx.fillRect(box.x, box.y, box.w, box.h)
      ctx.strokeStyle = hot ? '#f0c869' : '#6c8896'; ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1)
      ctx.fillStyle = hot ? '#fff0be' : '#b7d4e2'
      ctx.fillText(text, box.x + box.w / 2, box.y + box.h / 2 + 0.5)
    }

    // 4. 室外地点标识牌
    if (!map.indoor) {
      for (const [locId, P] of Object.entries(map.places)) {
        if (P.hidden) continue
        const pos = this.tileToScreen(P.tx, P.ty - P.r * 0.62)
        if (pos.x < 10 || pos.x > this.cssW - 10 || pos.y < 14 || pos.y > this.cssH - 14) continue
        const isHere = locId === currentLoc
        ctx.font = isHere ? '600 12px "Microsoft YaHei", "PingFang SC", sans-serif' : '500 11px "Microsoft YaHei", "PingFang SC", sans-serif'
        const tw = Math.ceil(ctx.measureText(P.name).width) + 14
        const box = placeBox(pos.x, pos.y, tw, 20, 54)
        ctx.fillStyle = isHere ? 'rgba(34, 28, 22, 0.88)' : 'rgba(20, 22, 26, 0.64)'
        ctx.fillRect(box.x, box.y, box.w, box.h)
        ctx.strokeStyle = isHere ? '#e6b85c' : 'rgba(200, 194, 178, 0.25)'
        ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1)
        ctx.fillStyle = isHere ? '#f7dc94' : 'rgba(226, 220, 204, 0.84)'
        ctx.fillText(P.name, box.x + box.w / 2, box.y + box.h / 2 + 0.5)
      }
    }

    // 5. 角色头顶演出气泡 & 漫画情绪徽章（先绘对白气泡，再把同角色情绪徽章避让停靠在气泡侧边，杜绝重叠）
    const headPos = (id) => {
      if (id === 'player') return this.tileToScreen(hero.tx, hero.ty - 1.45)
      const a = actors.find((x) => x.id === id && x.visible)
      return a ? this.tileToScreen(a.tx, a.ty - (a.isChar ? 1.45 : 1.15)) : null
    }

    const bubbleBoxes = this._bubbleBoxes
    bubbleBoxes.clear()
    for (const [id, bub] of this.bubbles.entries()) {
      if (bub.until < now) { this.bubbles.delete(id); continue }
      const p = headPos(id)
      if (!p) continue
      const fade = bub.until - now < 350 ? (bub.until - now) / 350 : 1
      ctx.save()
      ctx.globalAlpha = Math.max(0, Math.min(1, fade))
      ctx.font = '600 12.5px "Microsoft YaHei", "PingFang SC", sans-serif'
      const tw = Math.min(256, Math.ceil(ctx.measureText(bub.text).width) + 18)
      const bx = Math.max(12, Math.min(this.cssW - tw - 12, Math.round(p.x - tw / 2)))
      const by = Math.max(58, Math.round(p.y - 38))
      ctx.fillStyle = id === 'player' ? '#2c1f20' : '#f4ecd8'
      ctx.strokeStyle = id === 'player' ? '#e88b78' : '#1f1b1e'
      ctx.lineWidth = 2
      ctx.fillRect(bx, by, tw, 26)
      ctx.strokeRect(bx, by, tw, 26)
      const tx = Math.max(bx + 8, Math.min(bx + tw - 8, Math.round(p.x)))
      ctx.beginPath()
      ctx.moveTo(tx - 4, by + 26); ctx.lineTo(tx + 4, by + 26); ctx.lineTo(tx, by + 32)
      ctx.closePath(); ctx.fill(); ctx.stroke()
      ctx.fillStyle = id === 'player' ? '#faeae6' : '#1e1a1c'
      ctx.fillText(bub.text, bx + tw / 2, by + 13.5, tw - 12)
      ctx.restore()
      bubbleBoxes.set(id, { bx, by, tw })
    }

    for (const [id, em] of this.emotes.entries()) {
      if (em.until < now) { this.emotes.delete(id); continue }
      const p = headPos(id)
      if (!p) continue
      const st = EMOTE_STYLE[em.icon] || EMOTE_STYLE['!']
      const pop = Math.min(1, (now - em.born) / 140)
      const fade = em.until - now < 240 ? (em.until - now) / 240 : 1
      let ox = 0, oy = 0
      if (st.anim === 'shake') ox = Math.sin(now * 0.055) * 2
      else if (st.anim === 'bounce') oy = -Math.abs(Math.sin(now * 0.012)) * 3.5
      else if (st.anim === 'drop') oy = Math.min(4, ((now - em.born) / 280) * 3)
      else oy = Math.sin(now * 0.008) * 1.5

      const bb = bubbleBoxes.get(id)
      let x, y
      if (bb) {
        // 同角色有对白气泡时：漫画情绪徽章停靠在气泡侧边（4px 留白，永不遮挡对白或小尖尾）
        const placeRight = bb.bx + bb.tw + 30 <= this.cssW - 8
        x = (placeRight ? bb.bx + bb.tw + 16 : Math.max(16, bb.bx - 16)) + ox
        y = bb.by + 13 - (1 - pop) * 5 + oy
      } else {
        x = p.x + ox
        y = Math.max(66, p.y - 18) - (1 - pop) * 7 + oy
      }

      ctx.save()
      ctx.globalAlpha = Math.max(0, Math.min(1, fade))
      ctx.fillStyle = st.bg
      ctx.strokeStyle = st.border
      ctx.lineWidth = 2
      ctx.fillRect(Math.round(x - 12), Math.round(y - 11), 24, 21)
      ctx.strokeRect(Math.round(x - 12), Math.round(y - 11), 24, 21)
      if (!bb) {
        ctx.beginPath()
        ctx.moveTo(Math.round(x - 3), Math.round(y + 10))
        ctx.lineTo(Math.round(x + 3), Math.round(y + 10))
        ctx.lineTo(Math.round(x), Math.round(y + 14))
        ctx.closePath(); ctx.fill(); ctx.stroke()
      }
      ctx.font = '700 13px "Microsoft YaHei", sans-serif'
      ctx.fillStyle = st.fg
      ctx.fillText(em.icon, x, y)
      ctx.restore()
    }

    // 6. 2d6 像素掷骰舞台演出
    if (this.diceAnim) {
      const da = this.diceAnim
      const age = Math.max(0, now - da.born)
      if (age > da.rollMs + da.holdMs) {
        this.diceAnim = null
      } else {
        const rolling = age < da.rollMs
        const v1 = rolling ? ((((Math.floor(age / 65) * 3 + 1) % 6) + 6) % 6) : Math.max(0, Math.min(5, (da.d1 | 0) - 1))
        const v2 = rolling ? ((((Math.floor(age / 65) * 5 + 3) % 6) + 6) % 6) : Math.max(0, Math.min(5, (da.d2 | 0) - 1))
        const cx = Math.round(this.cssW / 2), cy = Math.round(this.cssH * 0.36)
        const bounce = rolling ? Math.abs(Math.sin(age * 0.028)) * 13 : Math.max(0, 1 - (age - da.rollMs) / 140) * 4
        const good = da.outcomeId === 'success' || da.outcomeId === 'great'
        const mid = da.outcomeId === 'partial' || da.outcomeId === 'mixed'

        ctx.save()
        if (!rolling && age - da.rollMs < 260) {
          const sp = (age - da.rollMs) / 260
          ctx.strokeStyle = good ? `rgba(142,224,168,${(1 - sp) * 0.75})` : mid ? `rgba(244,211,108,${(1 - sp) * 0.7})` : `rgba(239,138,122,${(1 - sp) * 0.75})`
          ctx.lineWidth = 2
          ctx.strokeRect(cx - 90 - sp * 10, cy - 44 - sp * 6, 180 + sp * 20, 88 + sp * 12)
        }
        ctx.fillStyle = 'rgba(16, 17, 22, 0.9)'
        ctx.strokeStyle = rolling ? '#c9a65a' : good ? '#68b882' : mid ? '#e6b85c' : '#d45d4a'
        ctx.lineWidth = 2
        ctx.fillRect(cx - 90, cy - 44, 180, 88)
        ctx.strokeRect(cx - 90, cy - 44, 180, 88)
        ctx.imageSmoothingEnabled = false
        if (DICE_SPRITES[v1]) ctx.drawImage(DICE_SPRITES[v1], cx - 44, Math.round(cy - 30 - bounce), 36, 36)
        if (DICE_SPRITES[v2]) ctx.drawImage(DICE_SPRITES[v2], cx + 8, Math.round(cy - 30 - bounce * 0.8), 36, 36)
        ctx.font = '700 13px "Microsoft YaHei", sans-serif'
        ctx.fillStyle = rolling ? '#d4c9b2' : good ? '#8ee0a8' : mid ? '#f4d36c' : '#ef8a7a'
        ctx.fillText(rolling ? '掷骰中……' : `${da.d1} + ${da.d2} · ${da.label}`, cx, cy + 26)
        ctx.restore()
      }
    }

    // 7. 物品获得聚光灯卡片
    this._renderItemSpotlights(ctx, now)

    // 8. 舞台演出横幅
    this._renderBanner(ctx, now)

    // 9. 飘字（池化）
    for (let i = 0; i < this.floats.length; i++) {
      const f = this.floats[i]
      if (!f.active) continue
      const age = now - f.born
      if (age >= f.dur) { f.active = false; continue }
      const p = age / f.dur
      const pos = this.tileToScreen(f.tx, f.ty - 1.5 - p * 1.1)
      ctx.save()
      ctx.globalAlpha = p < 0.7 ? 1 : (1 - p) / 0.3
      ctx.font = '700 13px "Microsoft YaHei", "PingFang SC", sans-serif'
      ctx.fillStyle = '#141216'; ctx.fillText(f.text, pos.x + 1, pos.y + 1)
      ctx.fillStyle = f.color; ctx.fillText(f.text, pos.x, pos.y)
      ctx.restore()
    }

    // 10. 宽银幕戏剧模式（结局与高潮）
    if (this.cinematic.progress > 0.005) {
      const cp = this.cinematic.progress
      const mood = CINEMATIC_MOODS[this.cinematic.mood] || CINEMATIC_MOODS.climax
      ctx.save()
      ctx.globalAlpha = cp
      ctx.fillStyle = mood.tint
      ctx.fillRect(0, 0, this.cssW, this.cssH)
      if (this._vigDark) {
        ctx.globalAlpha = cp * mood.vigAlpha
        ctx.drawImage(this._vigDark, 0, 0, this.cssW, this.cssH)
      }
      ctx.globalAlpha = cp
      if (this.cinematic.bars) {
        const barH = Math.round(Math.min(46, this.cssH * 0.068) * cp)
        ctx.fillStyle = '#09090d'
        ctx.fillRect(0, 0, this.cssW, barH)
        ctx.fillRect(0, this.cssH - barH, this.cssW, barH)
        ctx.fillStyle = 'rgba(232, 194, 108, 0.32)'
        ctx.fillRect(0, barH, this.cssW, 1)
        ctx.fillRect(0, this.cssH - barH - 1, this.cssW, 1)
      }
      ctx.restore()
    }

    // 11. 场景切换转场幕布 / 虹膜收放
    this._renderTransition(ctx, now, hero)
  }

  _renderBiomeParticles(ctx, dt, now, pxW, pxH, visMinX, visMinY, visMaxX, visMaxY) {
    for (let i = 0; i < this.biomeParticles.length; i++) {
      const p = this.biomeParticles[i]
      if (!p.active) continue
      if (p.kind === 'firefly' || p.kind === 'moon') {
        p.x += (p.vx + Math.sin(now * 0.0012 + p.phase) * 3) * dt
        p.y += (p.vy + Math.cos(now * 0.0015 + p.phase) * 2.5) * dt
        if (p.x < 8) p.x = pxW - 8; else if (p.x > pxW - 8) p.x = 8
        if (p.y < 8) p.y = pxH - 8; else if (p.y > pxH - 8) p.y = 8
        if (p.x < visMinX || p.x > visMaxX || p.y < visMinY || p.y > visMaxY) continue
        const glow = 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(now * 0.0038 + p.phase))
        ctx.fillStyle = p.kind === 'moon'
          ? `rgba(196, 226, 255, ${(glow * 0.7).toFixed(2)})`
          : `rgba(214, 242, 134, ${(glow * 0.8).toFixed(2)})`
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size)
      } else if (p.kind === 'mist' || p.kind === 'greenMist') {
        p.x += p.vx * dt
        p.y += (p.vy + Math.sin(now * 0.0007 + p.phase) * 1.2) * dt
        if (p.x > pxW + p.w) p.x = -p.w
        if (p.y < 12) p.y = pxH - 12
        if (p.x + p.w < visMinX || p.x > visMaxX || p.y + p.h < visMinY || p.y > visMaxY) continue
        const a = 0.075 + 0.04 * Math.sin(now * 0.001 + p.phase)
        ctx.fillStyle = p.kind === 'greenMist'
          ? `rgba(148, 222, 164, ${a.toFixed(3)})`
          : `rgba(192, 214, 212, ${a.toFixed(3)})`
        ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.round(p.w), Math.round(p.h))
      } else if (p.kind === 'drip') {
        p.y += p.vy * dt
        if (p.y > pxH - 16) {
          p.y = 24
          const sp = allocSlot(this.splashes)
          if (sp) { sp.x = p.x; sp.y = pxH - 20; sp.age = 0; sp.life = 0.28 }
        }
        if (p.x < visMinX || p.x > visMaxX || p.y < visMinY || p.y > visMaxY) continue
        ctx.fillStyle = 'rgba(170, 208, 228, 0.52)'
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 2)
      } else if (p.kind === 'dust') {
        p.x += (p.vx + Math.sin(now * 0.001 + p.phase) * 1.1) * dt
        p.y += p.vy * dt
        if (p.y < 24) p.y = pxH - 24
        if (p.x < 16) p.x = pxW - 16; else if (p.x > pxW - 16) p.x = 16
        if (p.x < visMinX || p.x > visMaxX || p.y < visMinY || p.y > visMaxY) continue
        const a = 0.16 + 0.22 * (0.5 + 0.5 * Math.sin(now * 0.0024 + p.phase))
        ctx.fillStyle = `rgba(238, 224, 188, ${a.toFixed(2)})`
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1)
      } else if (p.kind === 'leaf') {
        p.x += (p.vx + Math.sin(now * 0.0025 + p.phase) * 5) * dt
        p.y += p.vy * dt
        if (p.y > pxH + 6) { p.y = -4; p.x = Math.random() * pxW }
        if (p.x > pxW + 6) p.x = -4
        if (p.x < visMinX || p.x > visMaxX || p.y < visMinY || p.y > visMaxY) continue
        ctx.fillStyle = p.color
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 1)
      } else if (p.kind === 'ash') {
        p.x += (p.vx + Math.sin(now * 0.0018 + p.phase) * 3) * dt
        p.y += p.vy * dt
        if (p.y > pxH + 6) { p.y = -4; p.x = Math.random() * pxW }
        if (p.x > pxW + 6) p.x = -4
        if (p.x < visMinX || p.x > visMaxX || p.y < visMinY || p.y > visMaxY) continue
        ctx.fillStyle = 'rgba(202, 198, 192, 0.45)'
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size)
      }
    }
  }

  _renderItemSpotlights(ctx, now) {
    const itemSprite = Sprites.itemSprite
    for (let i = this.itemSpotlights.length - 1; i >= 0; i--) {
      const s = this.itemSpotlights[i]
      const age = now - s.born
      if (age >= s.dur) { this.itemSpotlights.splice(i, 1); continue }
      const p = age / s.dur
      const enter = Math.min(1, age / 180)
      const exit = age > s.dur - 300 ? (s.dur - age) / 300 : 1
      const alpha = Math.max(0, Math.min(1, enter * exit))
      const cy = Math.round(this.cssH * 0.22) + i * 58 - (1 - enter) * 10
      const cx = Math.round(this.cssW / 2)

      ctx.save()
      ctx.globalAlpha = alpha
      ctx.font = '700 13px "Microsoft YaHei", "PingFang SC", sans-serif'
      const nameW = ctx.measureText(s.name).width
      ctx.font = '500 11px "Microsoft YaHei", "PingFang SC", sans-serif'
      const subW = ctx.measureText(s.subtitle).width
      const boxW = Math.max(176, Math.ceil(Math.max(nameW, subW)) + 68)
      const boxH = 48
      const bx = Math.round(cx - boxW / 2), by = Math.round(cy - boxH / 2)

      ctx.fillStyle = 'rgba(18, 17, 22, 0.92)'
      ctx.strokeStyle = s.color
      ctx.lineWidth = 2
      ctx.fillRect(bx, by, boxW, boxH)
      ctx.strokeRect(bx, by, boxW, boxH)
      ctx.fillStyle = 'rgba(246, 214, 114, 0.16)'
      ctx.fillRect(bx + 8, by + 8, 32, 32)
      ctx.strokeStyle = 'rgba(246, 214, 114, 0.55)'
      ctx.lineWidth = 1
      ctx.strokeRect(bx + 8.5, by + 8.5, 31, 31)
      const sp = s.itemId ? itemSprite(s.itemId) : null
      if (sp) {
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(sp, bx + 12, by + 12, 24, 24)
      }
      ctx.textAlign = 'left'
      ctx.font = '700 13px "Microsoft YaHei", "PingFang SC", sans-serif'
      ctx.fillStyle = '#fff2c8'
      ctx.fillText(s.name, bx + 50, by + 18)
      ctx.font = '500 11px "Microsoft YaHei", "PingFang SC", sans-serif'
      ctx.fillStyle = '#c8bda4'
      ctx.fillText(s.subtitle, bx + 50, by + 34)
      const twk = 0.5 + 0.5 * Math.sin(p * Math.PI * 6)
      ctx.fillStyle = `rgba(255, 240, 184, ${twk.toFixed(2)})`
      ctx.fillRect(bx + 4, by + 4, 2, 2)
      ctx.fillRect(bx + boxW - 6, by + boxH - 6, 2, 2)
      ctx.restore()
    }
  }

  _renderBanner(ctx, now) {
    const bn = this.banner
    if (!bn) return
    const age = now - bn.born
    if (age >= bn.dur) { this.banner = null; return }
    const enter = Math.min(1, age / 240)
    const exit = age > bn.dur - 420 ? (bn.dur - age) / 420 : 1
    const alpha = Math.max(0, Math.min(1, enter * exit))
    const cx = Math.round(this.cssW / 2)
    const isChapter = bn.style === 'chapter'
    const cy = Math.round(isChapter ? this.cssH * 0.24 : 74) + (1 - enter) * -8

    ctx.save()
    ctx.globalAlpha = alpha
    const accent = bn.style === 'danger' ? '#e06652'
      : bn.style === 'moon' ? '#92bce8'
      : bn.style === 'clue' ? '#f6d672'
      : bn.style === 'chapter' ? '#f0c869'
      : '#d4b472'

    ctx.font = isChapter ? '700 19px "Microsoft YaHei", "PingFang SC", sans-serif' : '700 14px "Microsoft YaHei", "PingFang SC", sans-serif'
    const titleW = ctx.measureText(bn.title).width
    ctx.font = '500 11.5px "Microsoft YaHei", "PingFang SC", sans-serif'
    const subW = bn.subtitle ? ctx.measureText(bn.subtitle).width : 0
    const boxW = Math.min(this.cssW - 40, Math.max(isChapter ? 280 : 210, Math.ceil(Math.max(titleW, subW)) + 52))
    const boxH = isChapter ? (bn.subtitle ? 76 : 58) : (bn.subtitle ? 54 : 38)
    const bx = Math.round(cx - boxW / 2), by = Math.round(cy - boxH / 2)

    ctx.fillStyle = isChapter ? 'rgba(12, 12, 18, 0.90)' : 'rgba(18, 18, 24, 0.88)'
    ctx.fillRect(bx, by, boxW, boxH)
    ctx.strokeStyle = accent
    ctx.lineWidth = isChapter ? 2 : 1.5
    ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1)
    ctx.fillStyle = accent
    ctx.fillRect(bx + 12, by + 4, boxW - 24, 1)
    ctx.fillRect(bx + 12, by + boxH - 5, boxW - 24, 1)

    ctx.textAlign = 'center'
    if (bn.kicker) {
      ctx.font = '600 10.5px "Microsoft YaHei", "PingFang SC", sans-serif'
      ctx.fillStyle = accent
      ctx.fillText(bn.kicker, cx, by + (isChapter ? 17 : 13))
    }
    ctx.font = isChapter ? '700 18px "Microsoft YaHei", "PingFang SC", sans-serif' : '700 13.5px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillStyle = '#f8f0dc'
    const titleY = bn.kicker
      ? (bn.subtitle ? by + (isChapter ? 38 : 28) : by + boxH * 0.62)
      : (bn.subtitle ? by + boxH * 0.38 : by + boxH * 0.52)
    ctx.fillText(bn.title, cx, titleY, boxW - 28)
    if (bn.subtitle) {
      ctx.font = '500 11.5px "Microsoft YaHei", "PingFang SC", sans-serif'
      ctx.fillStyle = '#c8bfa8'
      ctx.fillText(bn.subtitle, cx, by + boxH - (isChapter ? 15 : 12), boxW - 28)
    }
    ctx.restore()
  }

  _renderTransition(ctx, now, hero) {
    const tr = this.transition
    if (!tr) return
    const age = now - tr.born
    const tCloseEnd = tr.closeMs
    const tHoldEnd = tr.closeMs + tr.holdMs
    const tTotal = tHoldEnd + tr.openMs

    let cover = 0
    if (age < tCloseEnd) {
      cover = tCloseEnd > 0 ? age / tCloseEnd : 1
    } else if (age < tHoldEnd) {
      if (!tr.midpointFired) {
        tr.midpointFired = true
        tr.onMidpoint?.()
      }
      cover = 1
    } else if (age < tTotal) {
      if (!tr.midpointFired) {
        tr.midpointFired = true
        tr.onMidpoint?.()
      }
      cover = tr.openMs > 0 ? 1 - (age - tHoldEnd) / tr.openMs : 0
    } else {
      if (!tr.midpointFired) {
        tr.midpointFired = true
        tr.onMidpoint?.()
      }
      this.transition = null
      tr.resolve?.()
      return
    }

    const eased = cover * cover * (3 - 2 * cover)
    ctx.save()
    if (tr.style === 'iris') {
      const focus = hero ? this.tileToScreen(hero.tx, hero.ty - 0.5) : { x: this.cssW / 2, y: this.cssH / 2 }
      const maxR = Math.hypot(Math.max(focus.x, this.cssW - focus.x), Math.max(focus.y, this.cssH - focus.y)) + 16
      const r = Math.max(0, maxR * (1 - eased))
      ctx.fillStyle = '#0a0a10'
      ctx.beginPath()
      ctx.rect(0, 0, this.cssW, this.cssH)
      if (r > 1) ctx.arc(focus.x, focus.y, r, 0, Math.PI * 2, true)
      ctx.fill('evenodd')
    } else {
      const col = tr.style === 'moon' ? '12, 18, 34'
        : tr.style === 'dawn' ? '34, 24, 16'
        : tr.style === 'door' ? '12, 10, 14'
        : '9, 9, 14'
      ctx.fillStyle = `rgba(${col}, ${Math.min(1, eased * 1.02).toFixed(3)})`
      ctx.fillRect(0, 0, this.cssW, this.cssH)
    }

    if (tr.label && eased > 0.42) {
      const textA = Math.min(1, (eased - 0.42) / 0.42)
      ctx.globalAlpha = textA
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 18px "Microsoft YaHei", "PingFang SC", sans-serif'
      ctx.fillStyle = tr.style === 'moon' ? '#cfe2ff' : '#f4dfa4'
      ctx.fillText(tr.label, this.cssW / 2, this.cssH / 2 - (tr.subtitle ? 10 : 0))
      if (tr.subtitle) {
        ctx.font = '500 12.5px "Microsoft YaHei", "PingFang SC", sans-serif'
        ctx.fillStyle = '#bfb8a8'
        ctx.fillText(tr.subtitle, this.cssW / 2, this.cssH / 2 + 16)
      }
    }
    ctx.restore()
  }
}
