// 像素画：瓦片、物件、小人。全部用 fillRect 程序化画出来，不用外部图片。
// 一格 16×16 逻辑像素，画布用 CSS 放大、image-rendering: pixelated。

export const T = 16

// —— 瓦片编号 ——
export const TILE = {
  GRASS: 1, PATH: 2, SLAB: 3, WHEAT: 4, FENCE: 5, HEDGE: 6, TREE: 7,
  WALL_BRICK: 8, WALL_STONE: 9, WALL_TIMBER: 10, WOOD: 11, EARTH: 12,
  CHAPEL: 13, CARPET: 14, PLANK: 15, WATER: 16, LOWWALL: 17, SAND: 18, DOOR: 19, RIDGE: 20,
}
const SOLID = new Set([TILE.FENCE, TILE.HEDGE, TILE.TREE, TILE.WALL_BRICK, TILE.WALL_STONE, TILE.WALL_TIMBER, TILE.WATER, TILE.LOWWALL])
export const walkable = tile => tile && !SOLID.has(tile)

/** 稳定的伪随机：同一格每次画出来都一样。 */
export function hash(...values) {
  let h = 2166136261
  for (const v of values) {
    const s = String(v)
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
    h ^= 0x9e37; h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
function rng(seed) {
  let s = seed || 1
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 10000) / 10000 }
}

const px = (c, x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h) }

function grass(c, x, y, r, flowers = true) {
  px(c, x, y, T, T, '#5b9a3d')
  for (let i = 0; i < 7; i++) px(c, x + (r() * 15 | 0), y + (r() * 14 | 0), 1, 2, r() < 0.5 ? '#4a8432' : '#73b24c')
  if (flowers && r() < 0.12) {
    const fx = x + 3 + (r() * 9 | 0), fy = y + 3 + (r() * 9 | 0)
    const col = ['#f4e36b', '#f2f2f2', '#e86a6a', '#b9a2f0'][r() * 4 | 0]
    px(c, fx, fy, 2, 2, col); px(c, fx + 4, fy + 3, 1, 1, col)
  }
}

export function drawTile(c, tile, tx, ty, kind = '') {
  const x = tx * T, y = ty * T
  const r = rng(hash(tx, ty, tile))
  switch (tile) {
    case TILE.GRASS: grass(c, x, y, r); break
    case TILE.PATH: {
      px(c, x, y, T, T, '#b88d57')
      for (let i = 0; i < 6; i++) px(c, x + (r() * 15 | 0), y + (r() * 15 | 0), 2, 1, r() < 0.5 ? '#a07646' : '#cfa56e')
      break
    }
    case TILE.SLAB: {
      px(c, x, y, T, T, '#a3a198')
      const off = (ty % 2) * 4
      px(c, x, y + 7, T, 1, '#7f7d75'); px(c, x, y + 15, T, 1, '#7f7d75')
      px(c, x + ((off + 0) % 16), y, 1, 7, '#7f7d75'); px(c, x + ((off + 8) % 16), y + 8, 1, 7, '#7f7d75')
      px(c, x + 1, y + 1, 5, 1, '#bdbbb2'); px(c, x + 9, y + 9, 5, 1, '#bdbbb2')
      if (r() < 0.25) px(c, x + 2 + (r() * 10 | 0), y + 2 + (r() * 10 | 0), 2, 1, '#8c8a82')
      break
    }
    case TILE.WHEAT: {
      px(c, x, y, T, T, '#7a5e36')
      for (let col = 1; col < 16; col += 3) {
        const top = 2 + (r() * 4 | 0)
        px(c, x + col, y + top, 1, 14 - top, r() < 0.4 ? '#a89c74' : '#c4b06a')
        px(c, x + col - (r() < 0.5 ? 1 : 0), y + top - 2, 2, 3, r() < 0.5 ? '#bfb58f' : '#d6c27a')
      }
      break
    }
    case TILE.RIDGE: {
      px(c, x, y, T, T, '#8e7046')
      for (let i = 0; i < 5; i++) px(c, x + (r() * 15 | 0), y + (r() * 15 | 0), 2, 1, '#6f5532')
      px(c, x, y, T, 1, '#6f8a3a'); px(c, x, y + 15, T, 1, '#6f8a3a')
      break
    }
    case TILE.FENCE: {
      grass(c, x, y, r, false)
      px(c, x, y + 5, T, 2, '#8b5a2b'); px(c, x, y + 10, T, 2, '#8b5a2b')
      px(c, x + 2, y + 3, 2, 11, '#6e4420'); px(c, x + 11, y + 3, 2, 11, '#6e4420')
      px(c, x, y + 5, T, 1, '#a97a46')
      break
    }
    case TILE.HEDGE: {
      grass(c, x, y, r, false)
      px(c, x + 1, y + 2, 14, 12, '#2f6a2a'); px(c, x, y + 4, 16, 8, '#2f6a2a')
      for (let i = 0; i < 8; i++) px(c, x + 1 + (r() * 13 | 0), y + 3 + (r() * 9 | 0), 2, 2, r() < 0.5 ? '#3f8a37' : '#245520')
      px(c, x + 1, y + 14, 14, 1, '#1d3f1a')
      break
    }
    case TILE.TREE: {
      grass(c, x, y, r, false)
      px(c, x + 3, y + 14, 10, 2, 'rgba(0,0,0,0.25)')
      px(c, x + 7, y + 10, 3, 5, '#5b3a1e')
      px(c, x + 2, y + 2, 12, 9, '#2c6e2e'); px(c, x + 1, y + 4, 14, 5, '#2c6e2e'); px(c, x + 4, y + 1, 8, 1, '#2c6e2e')
      px(c, x + 4, y + 3, 4, 2, '#4a9a44'); px(c, x + 3, y + 5, 2, 1, '#4a9a44'); px(c, x + 10, y + 8, 3, 2, '#1d5220')
      break
    }
    case TILE.WALL_BRICK: case TILE.WALL_STONE: case TILE.WALL_TIMBER: {
      const base = tile === TILE.WALL_BRICK ? '#7c4636' : tile === TILE.WALL_STONE ? '#bdb5a3' : '#6d4c33'
      const line = tile === TILE.WALL_BRICK ? '#4e2a20' : tile === TILE.WALL_STONE ? '#8d8574' : '#3e2a1a'
      const hi = tile === TILE.WALL_BRICK ? '#9a5a46' : tile === TILE.WALL_STONE ? '#d6cfbf' : '#8a6444'
      px(c, x, y, T, T, base)
      if (tile === TILE.WALL_TIMBER) {
        px(c, x, y, T, 2, line); px(c, x, y + 14, T, 2, line); px(c, x + 7, y, 2, T, line)
        px(c, x + 1, y + 3, 5, 1, hi)
      } else {
        for (let row = 0; row < 4; row++) {
          px(c, x, y + row * 4 + 3, T, 1, line)
          const o = row % 2 ? 4 : 0
          px(c, x + o, y + row * 4, 1, 3, line); px(c, x + o + 8, y + row * 4, 1, 3, line)
          px(c, x + o + 1, y + row * 4, 3, 1, hi)
        }
      }
      break
    }
    case TILE.WOOD: case TILE.DOOR: {
      px(c, x, y, T, T, '#a8743e')
      for (let row = 0; row < 4; row++) {
        px(c, x, y + row * 4 + 3, T, 1, '#7a5026')
        px(c, x + ((row * 5 + tx * 3) % 14), y + row * 4, 1, 3, '#7a5026')
      }
      if (tile === TILE.DOOR) { px(c, x, y, T, 2, '#5a3a1a'); px(c, x, y + 14, T, 2, '#5a3a1a') }
      break
    }
    case TILE.EARTH: {
      px(c, x, y, T, T, '#6c5848')
      for (let i = 0; i < 6; i++) px(c, x + (r() * 15 | 0), y + (r() * 15 | 0), 1, 1, r() < 0.5 ? '#574536' : '#7e6a58')
      if (r() < 0.2) px(c, x + 3 + (r() * 9 | 0), y + 3 + (r() * 9 | 0), 2, 1, '#2e2620')
      break
    }
    case TILE.CHAPEL: {
      const a = (tx + ty) % 2 ? '#d6cfbf' : '#b9b09e'
      px(c, x, y, T, T, a); px(c, x, y, T, 1, '#a39a88'); px(c, x, y, 1, T, '#a39a88')
      break
    }
    case TILE.CARPET: {
      px(c, x, y, T, T, '#8a2432'); px(c, x, y, 2, T, '#c9a640'); px(c, x + 14, y, 2, T, '#c9a640')
      px(c, x + 5, y + 6, 6, 4, '#a63446')
      break
    }
    case TILE.PLANK: {
      px(c, x, y, T, T, '#8c6a44')
      for (let col = 0; col < 4; col++) px(c, x + col * 4 + 3, y, 1, T, '#4e3a22')
      px(c, x, y + ((tx * 7) % 13), T, 1, '#6e5232')
      px(c, x + 1, y + 1, 1, 1, '#2d2418'); px(c, x + 13, y + 14, 1, 1, '#2d2418')
      break
    }
    case TILE.WATER: {
      px(c, x, y, T, T, '#2c69a8')
      for (let i = 0; i < 3; i++) px(c, x + (r() * 12 | 0), y + (r() * 15 | 0), 4, 1, '#3d7fc0')
      break
    }
    case TILE.SAND: {
      px(c, x, y, T, T, '#cdb57e')
      for (let i = 0; i < 6; i++) px(c, x + (r() * 15 | 0), y + (r() * 15 | 0), 1, 1, '#b39a62')
      break
    }
    case TILE.LOWWALL: {
      grass(c, x, y, r, false)
      px(c, x, y + 3, T, 11, '#8f8a80')
      px(c, x, y + 3, T, 2, '#b2ada3'); px(c, x, y + 8, T, 1, '#6c675e'); px(c, x + 5, y + 5, 1, 3, '#6c675e'); px(c, x + 12, y + 9, 1, 4, '#6c675e')
      px(c, x, y + 14, T, 1, '#4f4b44')
      break
    }
    default: px(c, x, y, T, T, '#222')
  }
}

/** 水面的闪光，每帧在可见的水格上叠一点。 */
export function shimmer(c, x, y, t, tx, ty) {
  const phase = ((t / 420) + (tx * 0.7 + ty * 1.3)) % 4
  const o = phase | 0
  c.fillStyle = 'rgba(190,225,255,0.55)'
  c.fillRect(x + ((o * 4 + tx * 5) % 12), y + 4 + ((ty * 3 + o) % 8), 3, 1)
  if (o % 2) c.fillRect(x + ((tx * 9 + o * 3) % 13), y + 11, 2, 1)
}

// —— 物件 ——
// 返回值是画到哪儿（让灯光知道哪里发亮）。y 是格子的左上角，物件可以往上画出格子（y-sort 由调用方负责）。
export function drawProp(c, kind, x, y, t) {
  switch (kind) {
    case 'well': {
      px(c, x + 1, y + 13, 14, 3, 'rgba(0,0,0,0.25)')
      px(c, x + 1, y + 4, 14, 11, '#8e8a82'); px(c, x + 2, y + 3, 12, 1, '#8e8a82')
      px(c, x + 3, y + 5, 10, 7, '#1b2a3a'); px(c, x + 5, y + 8, 4, 1, '#5d9bd6')
      px(c, x + 1, y + 4, 14, 1, '#b6b2a8'); px(c, x + 1, y + 12, 14, 1, '#6a665e')
      px(c, x + 1, y - 6, 2, 11, '#6e4420'); px(c, x + 13, y - 6, 2, 11, '#6e4420'); px(c, x + 1, y - 7, 14, 2, '#8b5a2b')
      px(c, x + 7, y - 5, 1, 9, '#d8c49a')
      break
    }
    case 'flagpole': {
      px(c, x + 4, y + 12, 8, 4, '#8e8a82'); px(c, x + 4, y + 12, 8, 1, '#b2ada3')
      px(c, x + 7, y - 18, 2, 30, '#9aa0a6'); px(c, x + 7, y - 18, 1, 30, '#c9ced3')
      px(c, x + 6, y - 19, 4, 2, '#c9a640')
      px(c, x + 9, y - 14, 1, 1, '#e9e2c9'); px(c, x + 9, y - 6, 1, 1, '#e9e2c9')
      break
    }
    case 'fire': case 'hearth': {
      const stone = kind === 'fire' ? '#5a504a' : '#7a6a5a'
      px(c, x + 1, y + 2, 14, 13, stone); px(c, x + 1, y + 2, 14, 2, '#8a7e74')
      px(c, x + 4, y + 7, 8, 7, '#1a0f08')
      const f = (t / 120 | 0) % 3
      px(c, x + 5, y + 10 - f, 6, 4 + f, '#e8641c'); px(c, x + 6, y + 9 - f, 4, 3, '#f5a623'); px(c, x + 7, y + 11, 2, 2, '#fff2a8')
      if (kind === 'fire') { px(c, x + 5, y - 4, 6, 6, stone); px(c, x + 6, y - 6 - f, 2, 2, 'rgba(160,160,160,0.6)') }
      break
    }
    case 'anvil': {
      px(c, x + 3, y + 13, 10, 2, 'rgba(0,0,0,0.3)')
      px(c, x + 2, y + 5, 12, 3, '#3a3f46'); px(c, x + 1, y + 5, 2, 2, '#3a3f46'); px(c, x + 5, y + 8, 6, 3, '#2c3036'); px(c, x + 4, y + 11, 8, 3, '#3a3f46')
      px(c, x + 3, y + 5, 10, 1, '#6a737e')
      break
    }
    case 'table': {
      px(c, x + 1, y + 13, 14, 2, 'rgba(0,0,0,0.25)')
      px(c, x + 1, y + 4, 14, 8, '#8b5a2b'); px(c, x + 1, y + 4, 14, 1, '#a97a46')
      px(c, x + 2, y + 12, 2, 3, '#5e3a1a'); px(c, x + 12, y + 12, 2, 3, '#5e3a1a')
      px(c, x + 3, y + 5, 10, 5, '#c9b88a'); px(c, x + 5, y + 6, 3, 2, '#7a9a3a'); px(c, x + 9, y + 7, 2, 2, '#c94a3a')
      break
    }
    case 'board': case 'notice': {
      px(c, x + 2, y + 6, 2, 10, '#5e3a1a'); px(c, x + 12, y + 6, 2, 10, '#5e3a1a')
      px(c, x + 1, y + 1, 14, 9, '#8b5a2b'); px(c, x + 1, y + 1, 14, 1, '#a97a46')
      px(c, x + 3, y + 3, 4, 5, '#efe6cf'); px(c, x + 8, y + 2, 5, 4, kind === 'board' ? '#cfc6ad' : '#efe6cf')
      px(c, x + 4, y + 4, 2, 1, '#555'); px(c, x + 9, y + 3, 3, 1, '#555')
      if (kind === 'board') px(c, x + 9, y + 6, 4, 1, '#efe6cf')
      break
    }
    case 'sign': {
      px(c, x + 3, y - 4, 2, 20, '#5e3a1a'); px(c, x + 3, y - 4, 10, 2, '#5e3a1a')
      px(c, x + 6, y - 2, 8, 7, '#6d4c33'); px(c, x + 7, y - 1, 6, 5, '#3a2a1a')
      px(c, x + 7, y + 1, 1, 1, '#000'); px(c, x + 9, y, 1, 1, '#000'); px(c, x + 11, y + 1, 1, 1, '#000')
      break
    }
    case 'chest': {
      px(c, x + 2, y + 13, 12, 2, 'rgba(0,0,0,0.3)')
      px(c, x + 2, y + 5, 12, 9, '#7a4a22'); px(c, x + 2, y + 5, 12, 3, '#9a6232'); px(c, x + 2, y + 8, 12, 1, '#3a220e')
      px(c, x + 7, y + 8, 2, 3, '#c9a640')
      break
    }
    case 'boat': {
      px(c, x - 2, y + 4, 20, 9, '#6e4420'); px(c, x - 1, y + 3, 18, 1, '#8b5a2b'); px(c, x, y + 13, 16, 1, '#4e2e12')
      px(c, x + 1, y + 5, 14, 6, '#8b5a2b'); px(c, x + 4, y + 6, 1, 4, '#5e3a1a'); px(c, x + 11, y + 6, 1, 4, '#5e3a1a')
      px(c, x - 3, y + 7, 1, 1, '#d8c49a'); px(c, x - 6, y + 6, 3, 1, '#d8c49a')
      break
    }
    case 'altar': {
      px(c, x + 1, y + 13, 14, 2, 'rgba(0,0,0,0.25)')
      px(c, x + 1, y + 5, 14, 9, '#a49c8c'); px(c, x + 1, y + 5, 14, 2, '#d6cfbf')
      px(c, x + 3, y + 4, 10, 4, '#f2efe6'); px(c, x + 7, y + 7, 2, 5, '#c9a640'); px(c, x + 6, y + 8, 4, 1, '#c9a640')
      const f = (t / 160 | 0) % 2
      px(c, x + 2, y + 1, 1, 3, '#f2efe6'); px(c, x + 13, y + 1, 1, 3, '#f2efe6')
      px(c, x + 2, y - f, 1, 1, '#f5c623'); px(c, x + 13, y - 1 + f, 1, 1, '#f5c623')
      break
    }
    case 'hatch': {
      px(c, x + 2, y + 3, 12, 11, '#5e3a1a'); px(c, x + 3, y + 4, 10, 9, '#7a4a22')
      px(c, x + 3, y + 8, 10, 1, '#4e2e12'); px(c, x + 7, y + 5, 2, 2, '#9aa0a6')
      break
    }
    case 'bed': {
      px(c, x + 1, y + 1, 14, 15, '#5e3a1a'); px(c, x + 2, y + 2, 12, 4, '#efe6cf'); px(c, x + 2, y + 6, 12, 9, '#4a6a9a'); px(c, x + 2, y + 6, 12, 1, '#6a8aba')
      break
    }
    case 'stone': {
      px(c, x + 2, y + 12, 12, 3, 'rgba(0,0,0,0.25)')
      px(c, x + 3, y + 4, 10, 9, '#7c7a74'); px(c, x + 4, y + 3, 7, 1, '#7c7a74'); px(c, x + 4, y + 4, 5, 2, '#a8a69e'); px(c, x + 10, y + 10, 2, 2, '#5c5a54')
      break
    }
    case 'dock': {
      px(c, x + 6, y + 4, 4, 10, '#5e3a1a'); px(c, x + 6, y + 4, 4, 1, '#8b5a2b'); px(c, x + 5, y + 8, 6, 1, '#d8c49a')
      break
    }
    case 'pew': {
      px(c, x, y + 6, 16, 6, '#6e4420'); px(c, x, y + 6, 16, 1, '#8b5a2b'); px(c, x + 1, y + 12, 2, 3, '#4e2e12'); px(c, x + 13, y + 12, 2, 3, '#4e2e12')
      break
    }
    case 'barrel': {
      px(c, x + 3, y + 13, 10, 2, 'rgba(0,0,0,0.3)')
      px(c, x + 3, y + 3, 10, 11, '#8b5a2b'); px(c, x + 3, y + 5, 10, 1, '#4a4a4a'); px(c, x + 3, y + 11, 10, 1, '#4a4a4a'); px(c, x + 4, y + 3, 8, 1, '#a97a46')
      break
    }
    // 小东西：放在地上的，比格子小一圈。
    case 'candle': {
      px(c, x + 6, y + 8, 4, 6, '#efe6cf'); px(c, x + 5, y + 13, 6, 2, '#9aa0a6')
      px(c, x + 7, y + 5 + ((t / 180 | 0) % 2), 2, 3, '#f5a623')
      break
    }
    case 'bowl': {
      px(c, x + 4, y + 9, 8, 4, '#8b5a2b'); px(c, x + 5, y + 8, 6, 2, '#b8663a'); px(c, x + 6, y + 5 - ((t / 300 | 0) % 2), 1, 2, 'rgba(255,255,255,0.5)')
      break
    }
    case 'bottle': {
      px(c, x + 6, y + 6, 4, 8, '#3a6a3a'); px(c, x + 7, y + 3, 2, 3, '#3a6a3a'); px(c, x + 7, y + 2, 2, 1, '#8b5a2b'); px(c, x + 7, y + 8, 1, 3, '#7aba7a')
      break
    }
    case 'bucket': {
      px(c, x + 4, y + 7, 8, 7, '#8b5a2b'); px(c, x + 4, y + 8, 8, 1, '#4a4a4a'); px(c, x + 5, y + 4, 6, 1, '#9aa0a6'); px(c, x + 4, y + 5, 1, 2, '#9aa0a6'); px(c, x + 11, y + 5, 1, 2, '#9aa0a6')
      break
    }
    case 'key': case 'metal': {
      px(c, x + 4, y + 8, 4, 4, '#b07a3a'); px(c, x + 5, y + 9, 2, 2, '#5a3a1a'); px(c, x + 8, y + 9, 5, 2, '#b07a3a'); px(c, x + 11, y + 11, 1, 2, '#b07a3a')
      break
    }
    case 'oar': {
      px(c, x + 2, y + 12, 12, 1, '#8b5a2b'); px(c, x + 2, y + 11, 3, 3, '#a97a46'); px(c, x + 11, y + 10, 4, 5, '#a97a46')
      break
    }
    case 'paper': {
      px(c, x + 4, y + 7, 8, 7, '#efe6cf'); px(c, x + 5, y + 9, 6, 1, '#777'); px(c, x + 5, y + 11, 4, 1, '#777'); px(c, x + 10, y + 7, 2, 2, '#3a2a1a')
      break
    }
    case 'cloth': {
      px(c, x + 3, y + 8, 10, 6, '#d6cfbf'); px(c, x + 3, y + 10, 10, 1, '#b9b09e'); px(c, x + 4, y + 8, 3, 2, '#a89c74')
      break
    }
    default: { // 布袋 + 一点闪光：说不出是什么的小东西
      px(c, x + 4, y + 8, 8, 6, '#a8865a'); px(c, x + 5, y + 7, 6, 1, '#a8865a'); px(c, x + 6, y + 6, 4, 1, '#6e4420')
      const s = (t / 250 | 0) % 4
      if (s === 0) { px(c, x + 12, y + 4, 1, 3, '#fff'); px(c, x + 11, y + 5, 3, 1, '#fff') }
    }
  }
}

/** 东西的 id/特征 → 画成什么。认不出来的就是一只小布袋。 */
export function propKind(id, thing = {}) {
  const key = `${id} ${(thing.traits ?? []).join(' ')} ${thing.name ?? ''}`
  const rules = [
    [/candle|蜡烛/, 'candle'], [/stew|bowl|炖|汤/, 'bowl'], [/wine|ale|酒/, 'bottle'],
    [/well_bucket|bucket|桶/, 'bucket'], [/village_well|\bwell\b|井/, 'well'], [/flagpole|旗杆/, 'flagpole'],
    [/forge_fire|炉/, 'fire'], [/hearth|壁炉|火塘/, 'hearth'], [/anvil|砧/, 'anvil'], [/stall_table|table|桌/, 'table'],
    [/notice|告示/, 'notice'], [/bill_board|board|板/, 'board'], [/inn_sign|sign|招牌/, 'sign'], [/oar_chest|chest|箱/, 'chest'],
    [/ferry_boat|boat|船/, 'boat'], [/altar|祭坛/, 'altar'], [/hatch|暗门|活板/, 'hatch'], [/bed|床/, 'bed'],
    [/key|钥匙/, 'key'],
    [/iron|铁/, 'metal'], [/\boar\b|桨/, 'oar'], [/letter|paper|信|纸/, 'paper'], [/sheet|cloth|布|单/, 'cloth'],
    [/village_stone|石/, 'stone'], [/dock/, 'dock'],
  ]
  for (const [re, kind] of rules) if (re.test(key)) return kind
  return 'sack'
}
export const BIG_PROPS = new Set(['well', 'flagpole', 'fire', 'hearth', 'anvil', 'table', 'notice', 'board', 'sign', 'chest', 'boat', 'altar', 'hatch', 'bed', 'stone', 'dock', 'pew', 'barrel'])
export const GLOWS = { fire: [60, 'rgba(255,150,60,'], hearth: [56, 'rgba(255,150,60,'], candle: [26, 'rgba(255,210,120,'], altar: [30, 'rgba(255,210,120,'], sign: [30, 'rgba(255,200,120,'] }

// —— 小人 ——
const SKIN = ['#f2c9a0', '#e0ac7e', '#c98e62', '#f6d5b5']
const HAIR = ['#3a2a1a', '#6a4422', '#a0662e', '#d8b46a', '#222', '#8a8a8a', '#7a2a1a']
const CLOTH = ['#3a6ab0', '#a03a3a', '#3a8a5a', '#8a6a3a', '#6a4a8a', '#5a5a5a', '#b0803a', '#2a5a6a', '#7a8a3a']
const PANTS = ['#3a3a4a', '#5a4a3a', '#4a3a2a', '#2a3a5a']

const LOOKS = {
  player: { skin: '#f2c9a0', hair: '#5a3a1a', shirt: '#2a7a8a', pants: '#4a3a2a', cape: '#a83a3a' },
  'char:smith': { skin: '#c98e62', hair: '#222', shirt: '#6a4a3a', pants: '#3a3a3a', apron: '#3a2a1a', big: true },
  'char:old_priest': { skin: '#f2c9a0', hair: '#e6e6e6', shirt: '#2a2a32', pants: '#2a2a32', robe: true },
  'char:child_ti': { skin: '#f6d5b5', hair: '#a0662e', shirt: '#4a9a5a', pants: '#4a9a5a', robe: true, small: true },
  'char:innkeeper': { skin: '#f2c9a0', hair: '#7a2a1a', shirt: '#a03a3a', pants: '#a03a3a', robe: true, apron: '#e6dcc6' },
  'char:minstrel': { skin: '#e0ac7e', hair: '#d8b46a', shirt: '#6a4a8a', pants: '#3a3a4a', hat: '#4a2a6a' },
  'char:ferryman': { skin: '#c98e62', hair: '#3a2a1a', shirt: '#2a5a6a', pants: '#3a3a4a', hat: '#8a7a4a' },
  'char:old_soldier': { skin: '#e0ac7e', hair: '#9a9a9a', shirt: '#5a6a4a', pants: '#3a3a3a', beard: '#bdbdbd' },
  'char:well_fetcher': { skin: '#f2c9a0', hair: '#6a4422', shirt: '#8a6a3a', pants: '#8a6a3a', robe: true, scarf: '#c9b88a' },
  'char:gleaner': { skin: '#e0ac7e', hair: '#3a2a1a', shirt: '#7a8a3a', pants: '#7a8a3a', robe: true, scarf: '#a03a3a' },
  'char:reaper': { skin: '#c98e62', hair: '#3a2a1a', shirt: '#b0803a', pants: '#4a3a2a', hat: '#e0c46a', big: true },
  'char:leaving_man': { skin: '#e0ac7e', hair: '#222', shirt: '#5a5a5a', pants: '#3a3a4a', pack: true },
}
export function lookOf(id) {
  if (LOOKS[id]) return LOOKS[id]
  const h = hash(id)
  return {
    skin: SKIN[h % SKIN.length], hair: HAIR[(h >>> 3) % HAIR.length], shirt: CLOTH[(h >>> 6) % CLOTH.length],
    pants: PANTS[(h >>> 10) % PANTS.length], robe: (h >>> 13) % 3 === 0, hat: (h >>> 15) % 5 === 0 ? '#6a5a3a' : null,
  }
}

/** 画一个小人。dir: down/up/left/right。frame: 0/1 迈腿。 */
export function drawPerson(c, look, x, y, dir, frame, bob = 0) {
  const s = look.small ? 2 : 0 // 小孩矮两像素
  y += s + bob
  px(c, x + 3, y + 14 - s, 10, 2, 'rgba(0,0,0,0.28)')
  // 腿
  const lift = frame ? 1 : 0
  if (look.robe) {
    px(c, x + 4, y + 9, 8, 5 - (s ? 1 : 0), look.pants)
    px(c, x + 5, y + 14 - (s ? 1 : 0), 2, 1, '#2a1a10'); px(c, x + 9, y + 14 - (s ? 1 : 0) - lift, 2, 1, '#2a1a10')
  } else {
    px(c, x + 5, y + 12, 2, 3 - (dir === 'left' || dir === 'right' ? 0 : lift), look.pants)
    px(c, x + 9, y + 12, 2, 3 - (dir === 'left' || dir === 'right' ? lift : 0) - (dir === 'down' || dir === 'up' ? (1 - lift) * 0 : 0), look.pants)
    px(c, x + 5, y + 14 - (frame && dir !== 'left' && dir !== 'right' ? 1 : 0), 2, 1, '#2a1a10')
    px(c, x + 9, y + 14 - (frame && (dir === 'left' || dir === 'right') ? 1 : 0), 2, 1, '#2a1a10')
  }
  // 披风（玩家）在背后
  if (look.cape && dir !== 'down') px(c, x + 4, y + 7, 8, 6, look.cape)
  if (look.pack && dir !== 'down') px(c, x + 4, y + 7, 8, 5, '#7a5a3a')
  // 身子
  const bw = look.big ? 10 : 8, bx = x + (16 - bw) / 2
  px(c, bx, y + 7, bw, 5, look.shirt)
  px(c, bx, y + 7, bw, 1, shade(look.shirt, 30))
  if (look.apron && dir === 'down') px(c, x + 6, y + 8, 4, 5, look.apron)
  // 胳膊
  const armSwing = frame ? 1 : 0
  if (dir === 'left' || dir === 'right') {
    px(c, x + 7, y + 8 + armSwing, 2, 3, shade(look.shirt, -25)); px(c, x + 7, y + 11 + armSwing, 2, 1, look.skin)
  } else {
    px(c, bx - 1, y + 8, 1, 3 + armSwing, shade(look.shirt, -25)); px(c, bx + bw, y + 8, 1, 4 - armSwing, shade(look.shirt, -25))
    px(c, bx - 1, y + 11 + armSwing, 1, 1, look.skin); px(c, bx + bw, y + 12 - armSwing, 1, 1, look.skin)
  }
  if (look.cape && dir === 'down') { px(c, x + 3, y + 7, 1, 5, look.cape); px(c, x + 12, y + 7, 1, 5, look.cape) }
  // 头
  px(c, x + 4, y + 1, 8, 6, look.skin)
  px(c, x + 4, y, 8, 2, look.hair); px(c, x + 5, y - 1, 6, 1, look.hair)
  if (dir === 'up') px(c, x + 4, y + 1, 8, 5, look.hair)
  else if (dir === 'left') { px(c, x + 8, y + 1, 4, 4, look.hair); px(c, x + 5, y + 3, 1, 1, '#1a1a1a') }
  else if (dir === 'right') { px(c, x + 4, y + 1, 4, 4, look.hair); px(c, x + 10, y + 3, 1, 1, '#1a1a1a') }
  else { px(c, x + 4, y + 1, 1, 3, look.hair); px(c, x + 11, y + 1, 1, 3, look.hair); px(c, x + 6, y + 3, 1, 1, '#1a1a1a'); px(c, x + 9, y + 3, 1, 1, '#1a1a1a') }
  if (look.beard && dir !== 'up') px(c, x + (dir === 'left' ? 4 : dir === 'right' ? 8 : 5), y + 5, dir === 'down' ? 6 : 4, 2, look.beard)
  if (look.scarf) { px(c, x + 3, y - 1, 10, 3, look.scarf); if (dir !== 'down') px(c, x + 4, y + 1, 8, 3, look.scarf) }
  if (look.hat) { px(c, x + 2, y + 0, 12, 1, look.hat); px(c, x + 4, y - 2, 8, 2, look.hat) }
  if (look.small && dir === 'down') { px(c, x + 3, y + 2, 1, 2, look.hair); px(c, x + 12, y + 2, 1, 2, look.hair) }
}

/** 不是人的角色：狗、狼、青蛙……用一只四条腿的小兽代替。 */
export function drawBeast(c, id, x, y, dir, frame, bob = 0) {
  const grey = /wolf/.test(id), frog = /frog/.test(id)
  y += bob
  px(c, x + 2, y + 13, 12, 2, 'rgba(0,0,0,0.28)')
  if (frog) {
    px(c, x + 3, y + 7, 10, 6, '#4a8a3a'); px(c, x + 4, y + 5, 3, 3, '#4a8a3a'); px(c, x + 9, y + 5, 3, 3, '#4a8a3a')
    px(c, x + 5, y + 6, 1, 1, '#000'); px(c, x + 10, y + 6, 1, 1, '#000'); px(c, x + 5, y + 10, 6, 2, '#a8c46a')
    return
  }
  const body = grey ? '#7a7a80' : '#9a6a3a', dark = grey ? '#55555a' : '#6e4420'
  const flip = dir === 'left'
  const X = v => flip ? x + 15 - v : x + v
  const R = (vx, vy, w, h, col) => px(c, flip ? x + 16 - vx - w : x + vx, y + vy, w, h, col)
  if (dir === 'up' || dir === 'down') {
    R(4, 5, 8, 8, body); R(5, 3, 6, 5, body); R(4, 2, 2, 2, dark); R(10, 2, 2, 2, dark)
    if (dir === 'down') { R(6, 5, 1, 1, '#000'); R(9, 5, 1, 1, '#000'); R(7, 7, 2, 1, '#000') }
    R(5, 13, 2, 1 + frame, dark); R(9, 13, 2, 2 - frame, dark)
    return
  }
  R(2, 7, 10, 5, body); R(10, 4, 5, 5, body); R(11, 3, 2, 2, dark); R(14, 6, 2, 2, '#000')
  R(12, 5, 1, 1, '#000'); R(0, 6 - frame, 3, 2, body)
  R(3, 12, 2, 2 + frame, dark); R(9, 12, 2, 3 - frame, dark)
  void X
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16)
  const ch = v => Math.max(0, Math.min(255, v + amount))
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`
}
