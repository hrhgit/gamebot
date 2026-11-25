// 把引擎里的“地方”摆成瓦片地图。
//
// 一个地方 = 一块 CW×CH 的房间。房间外圈是墙/篱笆/树，只有引擎里真的有 exit 的那一边才开口——
// 格子相邻不等于连通（REGION.md）。开口通向区域外的，就在地图边上留一条小路，踩上去才去问引擎。
// x/y 只用来摆位置；引擎说你在哪儿，前端就把你放到哪儿。

import { TILE } from './art.mjs'

export const CW = 9, CH = 7
const DIRS = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }
export const OPPOSITE = { north: 'south', south: 'north', east: 'west', west: 'east' }

const BUILDING = new Set(['shop', 'chapel', 'inn', 'house', 'church', 'room', 'castle', 'corridor', 'stairs', 'tower', 'stable', 'cave'])
const FLOOR = { shop: TILE.EARTH, chapel: TILE.CHAPEL, church: TILE.CHAPEL, inn: TILE.WOOD, house: TILE.WOOD, room: TILE.WOOD, castle: TILE.SLAB, corridor: TILE.SLAB, stairs: TILE.SLAB, tower: TILE.SLAB, stable: TILE.EARTH, cave: TILE.EARTH }
const WALL = { shop: TILE.WALL_BRICK, chapel: TILE.WALL_STONE, church: TILE.WALL_STONE, inn: TILE.WALL_TIMBER, house: TILE.WALL_TIMBER, cave: TILE.WALL_STONE }

const targetOf = exit => typeof exit === 'string' ? exit : exit?.to

/**
 * cells: [{ place, gx, gy }]（gx/gy 是房间坐标）。
 * 返回 { w, h, tiles, cellOf(x,y), origin(id), triggers, decor, places }。
 */
export function buildMap(cells, { margin = [3, 5, 3, 3] } = {}) {
  const [mt, mr, mb, ml] = margin
  const gw = Math.max(...cells.map(c => c.gx)) + 1, gh = Math.max(...cells.map(c => c.gy)) + 1
  const w = ml + gw * CW + mr, h = mt + gh * CH + mb
  const tiles = new Uint8Array(w * h)
  const owner = new Array(w * h).fill(null)
  const triggers = new Map() // "x,y" → { place, dir }
  const decor = []           // 只是摆设的东西（铁砧、长椅……），不能互动
  const byGrid = new Map(cells.map(c => [`${c.gx},${c.gy}`, c]))
  const byId = new Map(cells.map(c => [c.place.id, c]))
  const set = (x, y, t) => { if (x >= 0 && y >= 0 && x < w && y < h) tiles[y * w + x] = t }
  const get = (x, y) => (x >= 0 && y >= 0 && x < w && y < h) ? tiles[y * w + x] : 0
  const origin = c => ({ x: ml + c.gx * CW, y: mt + c.gy * CH })
  const hasRiver = cells.some(c => c.place.placeKind === 'wharf' || /河|埠|渡/.test(c.place.name))

  // 外边：树林，东边有河就是河。
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const inner = x >= ml && x < ml + gw * CW && y >= mt && y < mt + gh * CH
    if (inner) continue
    const edge = x < 1 || y < 1 || x >= w - 1 || y >= h - 1
    // 东边有河：区域外紧挨着就是水，最远一列是对岸的沙滩。
    const river = hasRiver && x >= ml + gw * CW
    if (river) set(x, y, x === w - 1 ? TILE.SAND : TILE.WATER)
    else set(x, y, edge || ((x * 7 + y * 13) % 5 === 0) ? TILE.TREE : ((x + y * 3) % 7 === 0 ? TILE.HEDGE : TILE.GRASS))
  }
  // 区域里没有地方的空格子：草地加几棵树。
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    if (byGrid.has(`${gx},${gy}`)) continue
    const o = origin({ gx, gy })
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) set(o.x + x, o.y + y, (x + y * 2) % 4 === 0 ? TILE.TREE : TILE.GRASS)
  }

  for (const cell of cells) {
    const p = cell.place, kind = p.placeKind ?? 'road'
    const o = origin(cell)
    const building = BUILDING.has(kind)
    const floor = building ? (FLOOR[kind] ?? TILE.WOOD) : kind === 'square' || kind === 'market' || kind === 'street' ? TILE.SLAB
      : kind === 'wharf' ? TILE.PLANK : kind === 'field' ? TILE.WHEAT : kind === 'shore' ? TILE.SAND : TILE.GRASS
    const ring = building ? (WALL[kind] ?? TILE.WALL_BRICK)
      : kind === 'field' ? TILE.FENCE : kind === 'square' ? TILE.LOWWALL : kind === 'wharf' ? TILE.WATER : kind === 'lake' ? TILE.WATER : TILE.HEDGE
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const gx = o.x + x, gy = o.y + y
      owner[gy * w + gx] = p.id
      const onRing = x === 0 || y === 0 || x === CW - 1 || y === CH - 1
      let t = onRing ? ring : floor
      // 码头：靠河那边是水，别的边是岸（不是水）。
      if (onRing && kind === 'wharf') {
        const east = !byGrid.has(`${cell.gx + 1},${cell.gy}`)
        t = (x === CW - 1 && east) ? TILE.WATER : TILE.HEDGE
      }
      if (onRing && ring === TILE.HEDGE && (x + y) % 3 === 0 && !building) t = TILE.TREE
      // 广场连着广场：整条边都敞开，是一片石板地，不是一格格小院。
      if (onRing && kind === 'square') {
        const open = dir => {
          const d = DIRS[dir], n = byGrid.get(`${cell.gx + d[0]},${cell.gy + d[1]}`)
          return n && n.place.placeKind === 'square' && (targetOf(p.exits?.[dir]) === n.place.id || targetOf(n.place.exits?.[OPPOSITE[dir]]) === p.id)
        }
        const sides = [y === 0 && 'north', y === CH - 1 && 'south', x === 0 && 'west', x === CW - 1 && 'east'].filter(Boolean)
        if (sides.every(open)) t = floor
      }
      set(gx, gy, t)
    }
    // 屋里中间的走道 / 野外的土路：从中心通到每个开口。
    const exits = Object.entries(p.exits ?? {})
    const pathTile = building ? (kind === 'chapel' || kind === 'church' ? TILE.CARPET : floor) : kind === 'field' ? TILE.RIDGE : kind === 'road' || kind === 'grove' || kind === 'trail' || kind === 'forest' ? TILE.PATH : floor
    const cx = o.x + 4, cy = o.y + 3
    if (kind === 'road' || kind === 'field' || kind === 'trail' || kind === 'grove' || kind === 'forest') {
      for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) set(x, y, pathTile)
    }
    if (kind === 'chapel' || kind === 'church') for (let y = o.y + 1; y < o.y + CH - 1; y++) set(cx, y, TILE.CARPET)
    for (const [dir, exit] of exits) {
      const d = DIRS[dir]
      if (!d) continue // 上/下：放在“行动”菜单里
      const target = targetOf(exit)
      const neighbor = byGrid.get(`${cell.gx + d[0]},${cell.gy + d[1]}`)
      const through = neighbor && neighbor.place.id === target
      if (neighbor && !through) continue // 引擎说通向别处：画不出来，留给菜单
      // 中心 → 边上开口
      const len = dir === 'north' || dir === 'south' ? 3 : 4
      for (let i = 1; i <= len; i++) {
        const x = cx + d[0] * i, y = cy + d[1] * i
        if (kind === 'road' || kind === 'field' || kind === 'trail' || kind === 'grove' || kind === 'forest' || i === len) set(x, y, i === len && building ? TILE.DOOR : pathTile)
        // 开口宽三格（门一格宽也行，但三格好走）
        if (i === len && !building) {
          const sx = d[1] ? 1 : 0, sy = d[0] ? 1 : 0
          set(x + sx, y + sy, pathTile); set(x - sx, y - sy, pathTile)
        }
      }
      if (!neighbor) {
        // 通向区域外：一条小路一直铺到地图边，第一格就是触发点。
        let x = cx + d[0] * (len + 1), y = cy + d[1] * (len + 1)
        let first = true
        while (x >= 0 && y >= 0 && x < w && y < h) {
          const onWater = get(x, y) === TILE.WATER || get(x, y) === TILE.SAND
          set(x, y, onWater ? TILE.PLANK : TILE.PATH)
          if (first) { triggers.set(`${x},${y}`, { place: p.id, dir }); first = false }
          x += d[0]; y += d[1]
        }
      }
    }
    // 摆设：铁砧、长椅、木桶……按特征/种类放一点，引擎里没有对应的东西，所以不能互动。
    const traits = p.traits ?? []
    if (traits.includes('anvil')) decor.push({ place: p.id, kind: 'anvil' })
    if (traits.includes('torn_bill_board')) decor.push({ place: p.id, kind: 'board' })
    if (traits.includes('village_stone')) decor.push({ place: p.id, kind: 'stone' })
    if (traits.includes('ferry_dock')) decor.push({ place: p.id, kind: 'dock' })
    if (kind === 'chapel' || kind === 'church') decor.push({ place: p.id, kind: 'pew', at: [2, 2] }, { place: p.id, kind: 'pew', at: [6, 2] }, { place: p.id, kind: 'pew', at: [2, 4] }, { place: p.id, kind: 'pew', at: [6, 4] })
    if (kind === 'inn') decor.push({ place: p.id, kind: 'barrel', at: [7, 1] })
  }
  // 两个房间之间：只要一边有路，两边都打开（墙是共用的感觉）。上面已经各自打开了自己那一侧。

  return {
    w, h, tiles, triggers, decor, cells: byId,
    tile: get,
    cellOf: (x, y) => (x >= 0 && y >= 0 && x < w && y < h) ? owner[y * w + x] : null,
    origin: id => { const c = byId.get(id); return c ? origin(c) : null },
  }
}

/** 一个房间里可以放人和东西的格子（避开中间十字路和外圈）。 */
export function slotsOf(map, id) {
  const o = map.origin(id)
  if (!o) return []
  const out = []
  for (let y = 1; y < CH - 1; y++) for (let x = 1; x < CW - 1; x++) {
    if (x === 4 || y === 3) continue
    out.push([o.x + x, o.y + y])
  }
  return out
}

/** 从 dir 方向走进这个房间时站在哪一格。 */
export function entryOf(map, id, movedDir) {
  const o = map.origin(id)
  if (!o) return null
  const from = OPPOSITE[movedDir]
  const spots = { north: [4, 1], south: [4, CH - 2], west: [1, 3], east: [CW - 2, 3] }
  const [x, y] = spots[from] ?? [4, 3]
  return { x: o.x + x, y: o.y + y }
}
