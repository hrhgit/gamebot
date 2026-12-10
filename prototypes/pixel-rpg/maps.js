// 室内外像素地图系统（前置新手小图 + 柳渡三片区拆分 + 4 间精绘室内 + 全世界程序化地图）：
// 0. 灰水官道（雨中荒亭室外 + 避雨茶棚室内）—— 极简新手引子
// 1. 柳渡室外拆为 3 张紧凑清爽子图：
//    - liudu_west  : 柳渡 · 西口南街（村口 + 南街 + 六婶家）
//    - liudu_center: 柳渡 · 镇中北街（井台 + 广场 + 礼拜堂/客栈/铁匠铺三扇推门）
//    - liudu_river : 柳渡 · 灰水河渡口（栈桥 + 河滩浅水 + 上游石埠）
// 2. 大地图（M 键）仍提供柳渡三片区完整全景图（buildLiuduOverview），方便一眼纵览全村。

import { TILE } from './sprites.js'
import { buildIndoorDoors, buildLandmarkMap, finalizeMap } from './world-maps.js'

const DIR_VEC = {
  north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0],
  up: [0.6, -0.8], down: [-0.6, 0.8], in: [0.8, 0.4], out: [-0.8, 0.4],
}

export const LIUDU_INDOORS = new Set([
  'loc:liudu_inn', 'loc:liudu_chapel', 'loc:liudu_forge', 'loc:liu_room',
])

export const LIUDU_ZONE_OF = {
  'loc:liudu_gate': 'liudu_west',
  'loc:liudu_south': 'liudu_west',
  'loc:liu_room': 'liudu_west',
  'loc:liudu_well': 'liudu_center',
  'loc:liudu_square': 'liudu_center',
  'loc:liudu_chapel': 'liudu_center',
  'loc:liudu_inn': 'liudu_center',
  'loc:liudu_forge': 'liudu_center',
  'loc:liudu_ferry': 'liudu_river',
  'loc:liudu_shallow': 'liudu_river',
  'loc:upstream_landing': 'liudu_river',
}

export const LIUDU_ZONE_NAME = {
  liudu_west: '柳渡 · 西口南街',
  liudu_center: '柳渡 · 镇中北街',
  liudu_river: '柳渡 · 灰水河渡口',
}

// 从室内出门后回到各自子图对应建筑正门前的坐标
export const LIUDU_DOOR_RETURNS = {
  'loc:liudu_chapel': { outLoc: 'loc:liudu_well', zone: 'liudu_center', tx: 7.5, ty: 9.0 },
  'loc:liudu_inn': { outLoc: 'loc:liudu_square', zone: 'liudu_center', tx: 16.0, ty: 9.0 },
  'loc:liudu_forge': { outLoc: 'loc:liudu_square', zone: 'liudu_center', tx: 23.0, ty: 8.9 },
  'loc:liu_room': { outLoc: 'loc:liudu_south', zone: 'liudu_west', tx: 17.5, ty: 14.1 },
  'tut:shelter': { outLoc: 'tut:road', zone: 'tut', tx: 10.5, ty: 8.1 },
}

const EXPLICIT_INDOORS = new Set([
  'tut:shelter',
  'loc:liudu_inn', 'loc:liudu_chapel', 'loc:liudu_forge', 'loc:liu_room',
  'loc:king_room', 'loc:castle_stair', 'loc:castle_hall',
  'loc:castle_kitchen', 'loc:castle_watch', 'loc:castle_stable',
  'loc:big_chapel', 'loc:chapel_bell', 'loc:chapel_cellar',
  'loc:golden_deer', 'loc:golden_deer_landing', 'loc:golden_deer_room',
  'loc:rain_shrine', 'loc:tt_mill', 'loc:witch_hut_in', 'loc:lake_hut',
  'loc:wolf_den', 'loc:barrow_pit', 'loc:barrow_deep',
  'loc:eatery', 'loc:salt_shop', 'loc:salt_store',
  'loc:north_watch', 'loc:post_stop', 'loc:pawnshop',
  'loc:market_butcher', 'loc:cooper', 'loc:watergate_rooms',
])

const EXPLICIT_OUTDOORS = new Set([
  'tut:road', 'loc:witch_hut', 'loc:marsh_deep', 'loc:capital_inn',
  'loc:kiln_shed', 'loc:south_tang', 'loc:post_halt', 'loc:back_lane',
  'loc:castle_gate', 'loc:castle_backyard', 'loc:silver_gate', 'loc:herb_market',
])

export function isIndoorPlace(locId, placeName = '') {
  if (EXPLICIT_INDOORS.has(locId)) return true
  if (EXPLICIT_OUTDOORS.has(locId)) return false
  if (!placeName) return false
  if (/栈桥|村口|街|路|道|桥|滩|口|岸|田|野|场|井|门外|院|巷|坡|林|沼泽·边缘|沼泽·深处|沉船|枯树|浮岛|车马店|水闸|外庭|堡后/.test(placeName) && !/屋里|房|客栈|饭铺|酒馆|教堂|礼拜堂|神庙|大殿|楼上|走廊|楼梯|那间|地洞|窑里|仓内|厅|室|祠|当铺|肉铺|箍桶铺|盐行|盐仓|磨坊|马厩|厨房|寝宫|钟楼|地窖|狼窝|巡夜棚|驿铺/.test(placeName)) {
    return false
  }
  return /屋|房|客栈|饭铺|酒馆|教堂|礼拜堂|神庙|大殿|楼上|走廊|楼梯|那间|地洞|深处|棚|屋里|仓内|厅|室|祠|寝宫|厨房|马厩|钟楼|地窖|磨坊|当铺|肉铺|箍桶铺|盐行|盐仓|狼窝|驿铺/.test(placeName)
}

function hashStr(s) {
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 }
  return h
}

function rng(seed) {
  let s = (seed >>> 0) || 1
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
}

function paintLine(tiles, W, H, x0, y0, x1, y1, kind, radius = 0.85) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue
        if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= radius) {
          if (tiles[y * W + x] !== 'water' && tiles[y * W + x] !== 'pier') tiles[y * W + x] = kind
        }
      }
    }
  }
}

function makeRoomBase(W, H, floorTile, wallTile, doorX) {
  const tiles = new Array(W * H).fill('void')
  const solid = new Uint8Array(W * H).fill(1)
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const isWall = y === 1 || y === 2 || y === H - 2 || x === 1 || x === W - 2
      tiles[y * W + x] = isWall ? wallTile : floorTile
      solid[y * W + x] = isWall ? 1 : 0
    }
  }
  const dx = Math.round(doorX)
  tiles[(H - 2) * W + dx] = 'doormat'; solid[(H - 2) * W + dx] = 0
  if (dx - 1 > 1) { tiles[(H - 2) * W + (dx - 1)] = 'doormat'; solid[(H - 2) * W + (dx - 1)] = 0 }
  return { tiles, solid }
}

// ============================================================================
// 0. 前置新手小图：「灰水官道 · 雨中荒亭」（室外 22x15 + 避雨茶棚室内 13x10）
// ============================================================================
export function buildTutorialMap(locId) {
  if (locId === 'tut:shelter') {
    const W = 13, H = 10
    const { tiles, solid } = makeRoomBase(W, H, 'wood', 'inWallWood', 6)
    solid[3 * W + 3] = 1; solid[4 * W + 9] = 1
    return finalizeMap({
      key: 'indoor:tut:shelter', area: '灰水官道', subLabel: '避雨茶棚', indoor: true, indoorLoc: 'tut:shelter',
      ambient: 'warm', W, H, tiles, solid, buildings: [],
      props: [
        { kind: 'hearth', tx: 3.3, ty: 3.3, animated: true, glow: true },
        { kind: 'tavernTable', tx: 9.2, ty: 4.9 },
        { kind: 'candle', tx: 9.2, ty: 4.2, animated: true, glow: true },
        { kind: 'bench', tx: 6.2, ty: 4.3 },
        { kind: 'crate', tx: 3.0, ty: 6.8 },
        { kind: 'barrel', tx: 10.2, ty: 7.0 },
      ],
      places: { 'tut:shelter': { tx: 6.5, ty: 5.5, r: 4.5, name: '避雨茶棚' } },
      doors: [{ to: 'tut:road', tx: 6.1, ty: 8.1, label: '出门 · 回雨中官道', exitIndoor: true }],
      exits: [],
      home: {
        'char:porter': ['tut:shelter', 4.6, 5.2],
        'item:travel_pack': ['tut:shelter', 8.2, 5.4],
      },
      sparkSpots: [], smokeSpots: [],
      startAt: { tx: 6.2, ty: 7.0 }, biome: 'indoor', region: 'liudu', particles: ['embers'], factKey: 'tut-in',
    })
  }

  // 室外：雨中官道
  const W = 22, H = 15
  const tiles = new Array(W * H).fill('grass')
  const solid = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) { tiles[y * W + x] = 'wild'; solid[y * W + x] = 1 }
  }
  paintLine(tiles, W, H, 1, 9.5, 21, 9.5, 'road', 1.2)
  paintLine(tiles, W, H, 10.5, 9.5, 10.5, 7.2, 'road', 1.0)
  for (let y = 8; y <= 10; y++) { solid[y * W + (W - 2)] = 0; solid[y * W + (W - 1)] = 0 }
  for (let y = 3; y <= 6; y++) for (let x = 8; x <= 12; x++) solid[y * W + x] = 1

  const props = [
    { kind: 'lantern', tx: 12.6, ty: 7.5, glow: true },
    { kind: 'signpost', tx: 19.0, ty: 8.2 },
    { kind: 'pine', tx: 4.2, ty: 5.2 },
    { kind: 'tree', tx: 16.2, ty: 5.4 },
    { kind: 'willow', tx: 5.0, ty: 12.6 },
    { kind: 'tree', tx: 15.6, ty: 12.8 },
    { kind: 'bush', tx: 7.6, ty: 11.8 },
    { kind: 'rock', tx: 13.8, ty: 11.6 },
  ]
  for (const p of props) {
    if (['tree', 'pine', 'willow'].includes(p.kind)) solid[Math.floor(p.ty - 0.3) * W + Math.floor(p.tx)] = 1
  }

  return finalizeMap({
    key: 'outdoor:灰水官道', area: '灰水官道', subLabel: '雨中荒亭', indoor: false,
    W, H, tiles, solid,
    buildings: [{ kind: 'shelter', tx: 10.5, ty: 7.0, doorTo: 'tut:shelter' }],
    props,
    places: { 'tut:road': { tx: 10.5, ty: 9.5, r: 4.5, name: '雨中荒亭' } },
    doors: [{ to: 'tut:shelter', tx: 10.5, ty: 7.35, label: '进 · 避雨茶棚' }],
    exits: [{ loc: 'enter_liudu', tx: 20.0, ty: 9.5, r: 1.7, label: '踏入柳渡村', dir: 'east' }],
    home: { 'item:road_stele': ['tut:road', 6.8, 8.2] },
    smokeSpots: [[11.9, 3.6]], sparkSpots: [],
    startAt: { tx: 4.6, ty: 9.5 }, biome: 'road', region: 'liudu', particles: ['rain'], factKey: 'tut-out',
  })
}

// ============================================================================
// 1. 柳渡 4 间精绘室内地图
// ============================================================================
function buildLiuduIndoor(locId) {
  if (locId === 'loc:liudu_inn') {
    const W = 16, H = 13
    const { tiles, solid } = makeRoomBase(W, H, 'wood', 'inWallWood', 8)
    for (let y = 5; y <= 10; y++) { tiles[y * W + 7] = 'carpet'; tiles[y * W + 8] = 'carpet' }
    for (let x = 5; x <= 10; x++) solid[4 * W + x] = 1
    solid[7 * W + 4] = 1; solid[7 * W + 11] = 1; solid[3 * W + 3] = 1; solid[3 * W + 12] = 1
    return finalizeMap({
      key: 'indoor:loc:liudu_inn', area: '柳渡', subLabel: '三只鸦客栈', indoor: true, indoorLoc: locId,
      ambient: 'warm', W, H, tiles, solid, buildings: [],
      props: [
        { kind: 'hearth', tx: 3.2, ty: 3.3, animated: true, glow: true },
        { kind: 'barCounter', tx: 8.0, ty: 4.9 },
        { kind: 'barrel', tx: 12.6, ty: 3.6 },
        { kind: 'barrel', tx: 13.4, ty: 4.3 },
        { kind: 'tavernTable', tx: 4.5, ty: 7.7 },
        { kind: 'tavernTable', tx: 11.4, ty: 7.7 },
        { kind: 'candle', tx: 4.5, ty: 7.0, animated: true, glow: true },
        { kind: 'candle', tx: 11.4, ty: 7.0, animated: true, glow: true },
        { kind: 'bench', tx: 4.5, ty: 9.2 },
        { kind: 'bench', tx: 11.4, ty: 9.2 },
        { kind: 'crate', tx: 2.6, ty: 9.8 },
      ],
      places: { 'loc:liudu_inn': { tx: 7.8, ty: 7.4, r: 5.5, name: '三只鸦客栈 · 堂内' } },
      doors: [{ to: 'loc:liudu_square', tx: 7.6, ty: 11.1, label: '出门 · 回镇中北街', exitIndoor: true }],
      exits: [],
      home: {
        'char:marta': ['loc:liudu_inn', 8.0, 4.0],
        'char:laoke': ['loc:liudu_inn', 3.4, 7.6],
        'char:huangliu': ['loc:liudu_inn', 12.6, 7.6],
      },
      sparkSpots: [], smokeSpots: [],
      startAt: { tx: 7.6, ty: 9.9 }, biome: 'indoor', region: 'liudu', particles: ['embers'], factKey: 'inn',
    })
  }

  if (locId === 'loc:liudu_chapel') {
    const W = 15, H = 14
    const { tiles, solid } = makeRoomBase(W, H, 'chapelFloor', 'inWallStone', 7)
    for (let y = 5; y <= 11; y++) tiles[y * W + 7] = 'carpet'
    for (let x = 5; x <= 9; x++) solid[3 * W + x] = 1
    for (const y of [6, 8, 10]) { solid[y * W + 3] = 1; solid[y * W + 4] = 1; solid[y * W + 10] = 1; solid[y * W + 11] = 1 }
    return finalizeMap({
      key: 'indoor:loc:liudu_chapel', area: '柳渡', subLabel: '小礼拜堂', indoor: true, indoorLoc: locId,
      ambient: 'cool', W, H, tiles, solid, buildings: [],
      props: [
        { kind: 'altar', tx: 7.5, ty: 3.9 },
        { kind: 'candle', tx: 5.3, ty: 3.8, animated: true, glow: true },
        { kind: 'candle', tx: 9.7, ty: 3.8, animated: true, glow: true },
        { kind: 'bookshelf', tx: 3.2, ty: 3.4 },
        { kind: 'pew', tx: 4.0, ty: 6.7 }, { kind: 'pew', tx: 10.9, ty: 6.7 },
        { kind: 'pew', tx: 4.0, ty: 8.7 }, { kind: 'pew', tx: 10.9, ty: 8.7 },
        { kind: 'pew', tx: 4.0, ty: 10.6 }, { kind: 'pew', tx: 10.9, ty: 10.6 },
      ],
      windows: [
        { tx: 4.2, ty: 3.0, w: 22, tint: 'rgba(176,206,232,0.09)' },
        { tx: 10.6, ty: 3.0, w: 22, tint: 'rgba(176,206,232,0.09)' },
      ],
      places: { 'loc:liudu_chapel': { tx: 7.5, ty: 7.5, r: 5.5, name: '小礼拜堂 · 堂内' } },
      doors: [{ to: 'loc:liudu_well', tx: 7.1, ty: 12.1, label: '出门 · 回镇中北街', exitIndoor: true }],
      exits: [],
      home: {
        'char:bran': ['loc:liudu_chapel', 7.5, 5.1],
        'item:letter_half': ['loc:liudu_chapel', 5.6, 7.6],
        'item:royal_banner': ['loc:liudu_chapel', 11.4, 4.2],
      },
      sparkSpots: [], smokeSpots: [],
      startAt: { tx: 7.3, ty: 10.8 }, biome: 'shrine', region: 'liudu', particles: ['dust'], factKey: 'chapel',
    })
  }

  if (locId === 'loc:liudu_forge') {
    const W = 15, H = 12
    const { tiles, solid } = makeRoomBase(W, H, 'forgeFloor', 'inWallBrick', 7)
    solid[3 * W + 3] = 1; solid[3 * W + 4] = 1; solid[6 * W + 7] = 1; solid[4 * W + 11] = 1
    return finalizeMap({
      key: 'indoor:loc:liudu_forge', area: '柳渡', subLabel: '铁匠铺', indoor: true, indoorLoc: locId,
      ambient: 'forge', W, H, tiles, solid, buildings: [],
      props: [
        { kind: 'furnace', tx: 3.8, ty: 3.9, animated: true, glow: true },
        { kind: 'anvil', tx: 7.5, ty: 6.5 },
        { kind: 'waterTrough', tx: 4.2, ty: 6.8 },
        { kind: 'weaponRack', tx: 11.4, ty: 3.8 },
        { kind: 'barrel', tx: 11.8, ty: 7.2 },
        { kind: 'crate', tx: 2.8, ty: 8.6 },
        { kind: 'crate', tx: 11.6, ty: 8.4 },
      ],
      places: { 'loc:liudu_forge': { tx: 7.5, ty: 6.5, r: 5.5, name: '铁匠铺 · 铺内' } },
      doors: [{ to: 'loc:liudu_square', tx: 7.1, ty: 10.1, label: '出门 · 回镇中北街', exitIndoor: true }],
      exits: [],
      home: { 'char:alma': ['loc:liudu_forge', 7.6, 5.4] },
      sparkSpots: [[7.5, 5.9], [3.8, 3.4]], smokeSpots: [],
      startAt: { tx: 7.3, ty: 8.9 }, biome: 'indoor', region: 'liudu', particles: ['embers'], factKey: 'forge',
    })
  }

  // 六婶家的屋里
  const W = 13, H = 11
  const { tiles, solid } = makeRoomBase(W, H, 'woodDark', 'inWallWood', 6)
  solid[4 * W + 3] = 1; solid[5 * W + 3] = 1; solid[4 * W + 9] = 1
  return finalizeMap({
    key: 'indoor:loc:liu_room', area: '柳渡', subLabel: '六婶家屋里', indoor: true, indoorLoc: locId,
    ambient: 'dim', W, H, tiles, solid, buildings: [],
    props: [
      { kind: 'bed', tx: 3.2, ty: 5.4 },
      { kind: 'tavernTable', tx: 9.2, ty: 4.9 },
      { kind: 'candle', tx: 9.2, ty: 4.2, animated: true, glow: true },
      { kind: 'crate', tx: 9.8, ty: 7.6 },
      { kind: 'bookshelf', tx: 6.2, ty: 3.3 },
    ],
    places: { 'loc:liu_room': { tx: 6.5, ty: 5.8, r: 4.8, name: '六婶家的屋里' } },
    doors: [{ to: 'loc:liudu_south', tx: 6.1, ty: 9.1, label: '出门 · 回南街', exitIndoor: true }],
    exits: [],
    home: {}, sparkSpots: [], smokeSpots: [],
    startAt: { tx: 6.3, ty: 7.9 }, biome: 'indoor', region: 'liudu', particles: ['dust'], factKey: 'liu',
  })
}

// ============================================================================
// 2. 柳渡 3 张独立室外子图（清爽聚焦、片区衔接）
// ============================================================================
function buildLiuduWest(facts = new Set()) {
  const W = 26, H = 20
  const tiles = new Array(W * H).fill('grass')
  const solid = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) { tiles[y * W + x] = 'wild'; solid[y * W + x] = 1 }
  }
  const doorOpened = facts.has('door_opened')

  // 道路：西口 → 村口 → 东北往镇中北街；村口 → 东南南街；村口 → 南往沼泽；南街 → 往灰窑
  paintLine(tiles, W, H, 0, 9.5, 9.5, 9.5, 'road', 1.2)
  paintLine(tiles, W, H, 9.5, 9.5, 16, 6.2, 'road', 1.1)
  paintLine(tiles, W, H, 16, 6.2, 25, 6.2, 'road', 1.1)
  paintLine(tiles, W, H, 9.5, 9.5, 13.5, 14.8, 'road', 1.1)
  paintLine(tiles, W, H, 13.5, 14.8, 19.5, 14.8, 'road', 1.1)
  paintLine(tiles, W, H, 10.5, 11.5, 10.5, 19, 'road', 1.0)
  paintLine(tiles, W, H, 18.5, 15.2, 20.5, 19, 'road', 1.0)

  // 打开四个出口边界可走格
  for (let y = 8; y <= 10; y++) { solid[y * W + 0] = 0; solid[y * W + 1] = 0 }
  for (let y = 5; y <= 7; y++) { solid[y * W + (W - 2)] = 0; solid[y * W + (W - 1)] = 0 }
  for (let x = 9; x <= 11; x++) { solid[(H - 2) * W + x] = 0; solid[(H - 1) * W + x] = 0 }
  for (let x = 19; x <= 21; x++) { solid[(H - 2) * W + x] = 0; solid[(H - 1) * W + x] = 0 }

  // 六婶家房子占地
  for (let y = 9; y <= 13; y++) for (let x = 15; x <= 19; x++) solid[y * W + x] = 1

  const props = [
    { kind: 'signpost', tx: 2.8, ty: 8.3 },
    { kind: 'signpost', tx: 23.0, ty: 5.0 },
    { kind: 'signpost', tx: 12.0, ty: 17.5 },
    { kind: 'willow', tx: 4.4, ty: 5.6 },
    { kind: 'tree', tx: 13.4, ty: 4.4 },
    { kind: 'tree', tx: 4.8, ty: 15.4 },
    { kind: 'tree', tx: 22.8, ty: 12.2 },
    { kind: 'bush', tx: 7.4, ty: 13.8 },
    { kind: 'bush', tx: 15.0, ty: 9.2 },
    { kind: 'rock', tx: 21.6, ty: 8.6 },
  ]
  for (const p of props) {
    if (['tree', 'willow'].includes(p.kind)) solid[Math.floor(p.ty - 0.3) * W + Math.floor(p.tx)] = 1
  }

  return finalizeMap({
    key: 'outdoor:liudu_west', area: '柳渡', zone: 'liudu_west', subLabel: '西口南街', indoor: false,
    W, H, tiles, solid,
    buildings: [{ kind: doorOpened ? 'liuDoorOpen' : 'liuClosed', tx: 17.5, ty: 13.5, doorTo: doorOpened ? 'loc:liu_room' : null }],
    props,
    places: {
      'loc:liudu_gate': { tx: 9.5, ty: 9.6, r: 3.5, name: '柳渡村口' },
      'loc:liudu_south': { tx: 17.5, ty: 15.4, r: 2.8, name: '南街' },
    },
    doors: doorOpened ? [{ to: 'loc:liu_room', tx: 17.5, ty: 13.85, label: '进 · 六婶家屋里' }] : [],
    exits: [
      { loc: 'loc:liudu_well', toZone: 'liudu_center', spawnAt: { tx: 3.1, ty: 14.6 }, tx: 24.1, ty: 6.2, r: 1.8, label: '往镇中北街', dir: 'east', subZone: true },
      { loc: 'loc:west_field', tx: 1.7, ty: 9.5, r: 1.7, label: '往西野', dir: 'west' },
      { loc: 'loc:marsh_edge', tx: 10.5, ty: 18.2, r: 1.7, label: '往沼泽', dir: 'south' },
      { loc: 'loc:kiln_shed', tx: 20.4, ty: 18.2, r: 1.7, label: '往灰窑', dir: 'south' },
    ],
    home: {
      'char:tidy': ['loc:liudu_gate', 11.0, 8.3],
      'item:notice': ['loc:liudu_gate', 7.3, 8.2],
      'char:cloaked': ['loc:liudu_gate', 6.1, 9.1],
      'item:flagpole': ['loc:liudu_gate', 9.2, 7.2],
      'item:mothers_bundle': ['loc:liudu_gate', 12.2, 8.6],
      'item:cloak_crack': ['loc:liudu_gate', 7.5, 9.2],
      'item:cloak_print': ['loc:liudu_gate', 6.6, 8.2],
      'item:gate_stone_flat': ['loc:liudu_gate', 8.3, 8.9],
      'char:liu_shen': ['loc:liudu_south', 19.6, 15.1],
      'item:ash_heap': ['loc:liudu_south', 14.6, 15.6],
      'item:door': ['loc:liudu_south', 17.5, 13.9],
    },
    smokeSpots: [], sparkSpots: [],
    startAt: { tx: 8.6, ty: 10.2 }, biome: 'village', region: 'liudu', particles: ['rain'], factKey: `w${doorOpened ? 1 : 0}`,
  })
}

function buildLiuduCenter() {
  const W = 28, H = 20
  const tiles = new Array(W * H).fill('grass')
  const solid = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) { tiles[y * W + x] = 'wild'; solid[y * W + x] = 1 }
  }
  // 广场铺石
  for (let y = 11; y <= 16; y++) for (let x = 14; x <= 21; x++) tiles[y * W + x] = 'cobble'

  // 道路：西口进井台 → 广场 → 东口去渡口；北街串起礼拜堂/客栈/铁匠铺
  paintLine(tiles, W, H, 0, 14.6, 8.0, 14.6, 'road', 1.1)
  paintLine(tiles, W, H, 8.0, 14.6, 17.5, 13.8, 'road', 1.1)
  paintLine(tiles, W, H, 21.0, 13.8, 27.0, 13.8, 'road', 1.1)
  paintLine(tiles, W, H, 6.0, 9.2, 24.0, 9.2, 'road', 1.1)
  paintLine(tiles, W, H, 7.5, 14.0, 7.5, 9.2, 'road', 1.0)
  paintLine(tiles, W, H, 16.0, 11.5, 16.0, 9.2, 'road', 1.0)
  paintLine(tiles, W, H, 22.8, 13.0, 22.8, 9.2, 'road', 1.0)

  for (let y = 13; y <= 15; y++) { solid[y * W + 0] = 0; solid[y * W + 1] = 0 }
  for (let y = 13; y <= 15; y++) { solid[y * W + (W - 2)] = 0; solid[y * W + (W - 1)] = 0 }

  // 北街三栋建筑碰撞 + 井台 + 广场货摊
  for (let y = 3; y <= 7; y++) {
    for (let x = 5; x <= 9; x++) solid[y * W + x] = 1
    for (let x = 12; x <= 19; x++) solid[y * W + x] = 1
    for (let x = 21; x <= 25; x++) solid[y * W + x] = 1
  }
  for (let y = 12; y <= 13; y++) for (let x = 7; x <= 8; x++) solid[y * W + x] = 1
  for (let x = 18; x <= 20; x++) solid[11 * W + x] = 1

  const props = [
    { kind: 'well', tx: 8.0, ty: 13.4 },
    { kind: 'stall', tx: 19.3, ty: 11.7 },
    { kind: 'furnace', tx: 20.8, ty: 7.9, animated: true, glow: true },
    { kind: 'anvil', tx: 21.8, ty: 8.4 },
    { kind: 'bench', tx: 10.6, ty: 8.3 },
    { kind: 'bench', tx: 21.4, ty: 16.2 },
    { kind: 'barrel', tx: 11.6, ty: 8.1 },
    { kind: 'crate', tx: 16.4, ty: 11.6 },
    { kind: 'lantern', tx: 13.0, ty: 8.3, glow: true },
    { kind: 'lantern', tx: 18.8, ty: 8.3, glow: true },
    { kind: 'signpost', tx: 2.8, ty: 13.2 },
    { kind: 'signpost', tx: 25.0, ty: 12.6 },
    { kind: 'tree', tx: 3.4, ty: 6.2 },
    { kind: 'tree', tx: 11.0, ty: 4.8 },
    { kind: 'tree', tx: 26.2, ty: 6.4 },
    { kind: 'bush', tx: 4.4, ty: 17.0 },
    { kind: 'bush', tx: 12.4, ty: 16.8 },
    { kind: 'bush', tx: 24.4, ty: 17.0 },
  ]
  for (const p of props) {
    if (['tree', 'furnace', 'well'].includes(p.kind)) solid[Math.floor(p.ty - 0.3) * W + Math.floor(p.tx)] = 1
  }

  return finalizeMap({
    key: 'outdoor:liudu_center', area: '柳渡', zone: 'liudu_center', subLabel: '镇中北街', indoor: false,
    W, H, tiles, solid,
    buildings: [
      { kind: 'chapel', tx: 7.5, ty: 7.9, doorTo: 'loc:liudu_chapel' },
      { kind: 'inn', tx: 16.0, ty: 7.9, doorTo: 'loc:liudu_inn' },
      { kind: 'forge', tx: 23.5, ty: 7.8, doorTo: 'loc:liudu_forge' },
    ],
    props,
    places: {
      'loc:liudu_well': { tx: 8.0, ty: 14.8, r: 3.0, name: '井台' },
      'loc:liudu_square': { tx: 17.6, ty: 14.0, r: 3.6, name: '广场' },
    },
    doors: [
      { to: 'loc:liudu_chapel', tx: 7.5, ty: 8.25, label: '进 · 小礼拜堂' },
      { to: 'loc:liudu_inn', tx: 16.0, ty: 8.25, label: '进 · 三只鸦客栈' },
      { to: 'loc:liudu_forge', tx: 23.0, ty: 8.15, label: '进 · 铁匠铺' },
    ],
    exits: [
      { loc: 'loc:liudu_gate', toZone: 'liudu_west', spawnAt: { tx: 22.0, ty: 6.3 }, tx: 1.7, ty: 14.6, r: 1.8, label: '回西口南街', dir: 'west', subZone: true },
      { loc: 'loc:liudu_ferry', toZone: 'liudu_river', spawnAt: { tx: 3.2, ty: 10.2 }, tx: 26.2, ty: 13.8, r: 1.8, label: '往灰水河渡口', dir: 'east', subZone: true },
    ],
    home: {
      'char:lian': ['loc:liudu_well', 9.8, 14.2],
      'char:old_zhou': ['loc:liudu_well', 6.4, 16.2],
      'item:old_zhou_cart': ['loc:liudu_well', 4.6, 15.6],
      'char:pedlar': ['loc:liudu_square', 19.4, 12.8],
      'char:peer': ['loc:liudu_square', 15.2, 13.2],
      'char:square_crowd': ['loc:liudu_square', 17.2, 14.8],
      'char:square_few': ['loc:liudu_square', 17.2, 14.8],
      'item:square_marks': ['loc:liudu_square', 18.6, 15.4],
    },
    smokeSpots: [[18.4, 3.2], [24.9, 3.4]],
    sparkSpots: [[20.8, 7.3]],
    startAt: { tx: 8.0, ty: 15.0 }, biome: 'village', region: 'liudu', particles: ['rain'], factKey: 'c',
  })
}

function buildLiuduRiver(facts = new Set()) {
  const W = 26, H = 20
  const tiles = new Array(W * H).fill('grass')
  const solid = new Uint8Array(W * H)
  const upstreamClosed = facts.has('upstream_closed')
  const riverLeft = (y) => Math.round(16 + Math.sin(y * 0.28) * 1.2)

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x < 2 || y < 2 || y >= H - 2) { tiles[y * W + x] = 'wild'; solid[y * W + x] = 1 }
  }
  for (let y = 0; y < H; y++) {
    const rl = riverLeft(y)
    for (let x = rl; x < W; x++) {
      if (x >= rl + 7) { tiles[y * W + x] = 'wild'; solid[y * W + x] = 1 }
      else if (x === rl && y >= 13 && y <= 17) tiles[y * W + x] = 'shallow'
      else { tiles[y * W + x] = 'water'; solid[y * W + x] = 1 }
    }
    if (y >= 13 && y <= 17) {
      for (let x = rl - 4; x < rl; x++) tiles[y * W + x] = 'sand'
      tiles[y * W + rl] = 'shallow'; solid[y * W + rl] = 0
    }
  }
  // 道路：西口 → 渡口栈桥；分岔往南去河滩浅水；往北去上游石埠
  paintLine(tiles, W, H, 0, 10.2, 15.0, 10.2, 'road', 1.1)
  paintLine(tiles, W, H, 7.0, 10.2, 11.5, 15.0, 'road', 1.0)
  paintLine(tiles, W, H, 9.5, 10.2, 12.6, 4.2, 'road', 1.0)
  for (let y = 9; y <= 11; y++) { solid[y * W + 0] = 0; solid[y * W + 1] = 0 }

  // 渡口木栈桥
  for (let y = 9; y <= 11; y++) for (let x = 14; x <= 19; x++) { tiles[y * W + x] = 'pier'; solid[y * W + x] = 0 }
  if (upstreamClosed) for (let x = 10; x <= 15; x++) solid[6 * W + x] = 1

  const props = [
    { kind: 'lantern', tx: 14.3, ty: 8.8, glow: true },
    { kind: 'signpost', tx: 2.8, ty: 9.0 },
    { kind: 'willow', tx: 14.4, ty: 7.4 },
    { kind: 'willow', tx: 13.8, ty: 12.8 },
    { kind: 'willow', tx: 23.6, ty: 6.0 },
    { kind: 'willow', tx: 23.8, ty: 14.2 },
    { kind: 'tree', tx: 5.0, ty: 4.8 },
    { kind: 'tree', tx: 5.2, ty: 16.6 },
    { kind: 'bush', tx: 8.6, ty: 14.8 },
    { kind: 'rock', tx: 11.2, ty: 3.4 },
    { kind: 'reeds', tx: 15.6, ty: 12.6 },
    { kind: 'reeds', tx: 16.0, ty: 17.6 },
    { kind: 'reeds', tx: 15.4, ty: 4.8 },
  ]
  if (upstreamClosed) props.push({ kind: 'rope', tx: 12.6, ty: 6.7 })
  for (const p of props) {
    if (['tree', 'willow'].includes(p.kind)) solid[Math.floor(p.ty - 0.3) * W + Math.floor(p.tx)] = 1
  }

  return finalizeMap({
    key: 'outdoor:liudu_river', area: '柳渡', zone: 'liudu_river', subLabel: '灰水河渡口', indoor: false,
    W, H, tiles, solid, buildings: [], props,
    places: {
      'loc:liudu_ferry': { tx: 16.2, ty: 10.2, r: 2.8, name: '渡口栈桥' },
      'loc:liudu_shallow': { tx: 13.5, ty: 15.2, r: 2.8, name: '河滩浅水' },
      'loc:upstream_landing': { tx: 12.6, ty: 4.2, r: 2.2, name: '上游石埠', hidden: upstreamClosed },
    },
    doors: [],
    exits: [
      { loc: 'loc:liudu_square', toZone: 'liudu_center', spawnAt: { tx: 24.4, ty: 13.8 }, tx: 1.7, ty: 10.2, r: 1.8, label: '回镇中北街', dir: 'west', subZone: true },
    ],
    home: {
      'char:grimm': ['loc:liudu_ferry', 16.6, 9.7],
      'char:woman': ['loc:liudu_ferry', 14.8, 10.7],
      'char:dog': ['loc:liudu_ferry', 15.6, 11.4],
      'item:dog_pad': ['loc:liudu_ferry', 14.4, 11.5],
      'item:oar': ['loc:liudu_ferry', 18.4, 9.6],
      'item:boat': ['loc:liudu_ferry', 19.9, 12.1],
      'item:ferry_mark': ['loc:liudu_ferry', 17.6, 11.1],
      'char:se': ['loc:liudu_shallow', 13.8, 15.4],
    },
    smokeSpots: [], sparkSpots: [],
    startAt: { tx: 13.2, ty: 10.2 }, biome: 'river', region: 'liudu', particles: ['rain'], factKey: `r${upstreamClosed ? 1 : 0}`,
  })
}

// 供大地图（M 键）展示柳渡完整三片区全景
export function buildLiuduOverview(facts = new Set()) {
  const W = 46, H = 32
  const tiles = new Array(W * H).fill('grass')
  const solid = new Uint8Array(W * H)
  const riverLeft = (y) => Math.round(36 + Math.sin(y * 0.22) * 1.4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < 2 || y < 2 || y >= H - 2) tiles[y * W + x] = 'wild'
  for (let y = 0; y < H; y++) {
    const rl = riverLeft(y)
    for (let x = rl; x < W; x++) tiles[y * W + x] = x >= rl + 7 ? 'wild' : (x === rl && y >= 20 && y <= 26 ? 'shallow' : 'water')
    if (y >= 20 && y <= 26) for (let x = rl - 4; x < rl; x++) tiles[y * W + x] = 'sand'
  }
  for (let y = 13; y <= 18; y++) for (let x = 19; x <= 26; x++) tiles[y * W + x] = 'cobble'
  for (const pts of [
    [[0, 22], [8, 22], [12, 16], [22, 15.5], [35, 15.5]],
    [[7, 10], [29, 10], [33.5, 9], [33.5, 4]],
    [[12, 15.5], [10.5, 10]], [[21, 15], [20, 10]], [[25, 15], [29, 10]],
    [[24, 18], [33, 23]], [[8, 22], [18.5, 25.5], [22.5, 18]],
    [[11, 24], [12.5, 31]], [[20, 25.5], [25, 31]],
  ]) for (let i = 0; i < pts.length - 1; i++) paintLine(tiles, W, H, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 'road', 1.1)
  for (let y = 14; y <= 16; y++) for (let x = 34; x <= 39; x++) tiles[y * W + x] = 'pier'

  const doorOpened = facts.has('door_opened'), upstreamClosed = facts.has('upstream_closed')
  return {
    key: 'overview:柳渡', area: '柳渡', indoor: false, W, H, tiles, solid,
    buildings: [
      { kind: 'chapel', tx: 10, ty: 8.9, doorTo: 'loc:liudu_chapel' },
      { kind: 'inn', tx: 20, ty: 8.9, doorTo: 'loc:liudu_inn' },
      { kind: 'forge', tx: 29, ty: 8.8, doorTo: 'loc:liudu_forge' },
      { kind: doorOpened ? 'liuDoorOpen' : 'liuClosed', tx: 18.5, ty: 23.6, doorTo: doorOpened ? 'loc:liu_room' : null },
    ],
    places: {
      'loc:liudu_gate': { tx: 8.5, ty: 22.0, r: 3.6, name: '柳渡村口' },
      'loc:liudu_well': { tx: 12.0, ty: 15.6, r: 2.5, name: '井台' },
      'loc:liudu_square': { tx: 22.5, ty: 15.6, r: 3.4, name: '广场' },
      'loc:liudu_ferry': { tx: 36.2, ty: 15.2, r: 2.8, name: '渡口栈桥' },
      'loc:liudu_shallow': { tx: 33.4, ty: 23.0, r: 2.8, name: '河滩浅水' },
      'loc:upstream_landing': { tx: 33.5, ty: 4.5, r: 2.3, name: '上游石埠', hidden: upstreamClosed },
      'loc:liudu_south': { tx: 18.5, ty: 25.4, r: 2.8, name: '南街' },
    },
    doors: [
      { to: 'loc:liudu_chapel', tx: 10.0, ty: 9.25, label: '进 · 小礼拜堂' },
      { to: 'loc:liudu_inn', tx: 20.0, ty: 9.25, label: '进 · 三只鸦客栈' },
      { to: 'loc:liudu_forge', tx: 28.4, ty: 9.15, label: '进 · 铁匠铺' },
      ...(doorOpened ? [{ to: 'loc:liu_room', tx: 18.5, ty: 23.95, label: '进 · 六婶家屋里' }] : []),
    ],
    exits: [
      { loc: 'loc:west_field', tx: 1.6, ty: 22.0, r: 1.8, label: '往西野', dir: 'west' },
      { loc: 'loc:marsh_edge', tx: 12.5, ty: 29.8, r: 1.8, label: '往沼泽', dir: 'south' },
      { loc: 'loc:kiln_shed', tx: 25.0, ty: 29.8, r: 1.8, label: '往灰窑', dir: 'south' },
    ],
    // 片区坐标映射，供大地图标出玩家红点
    zoneHeroPos: (zone, hero) => {
      if (zone === 'liudu_west') return { tx: Math.max(2, Math.min(20, hero.tx * 0.72 + 2)), ty: Math.max(18, Math.min(28, hero.ty * 0.65 + 15.5)) }
      if (zone === 'liudu_center') return { tx: Math.max(8, Math.min(31, hero.tx * 0.85 + 5.5)), ty: Math.max(9, Math.min(18, hero.ty * 0.65 + 5.2)) }
      if (zone === 'liudu_river') return { tx: Math.max(30, Math.min(41, hero.tx * 0.55 + 26.5)), ty: Math.max(4, Math.min(25, hero.ty * 1.05 + 4)) }
      return { tx: 8.5, ty: 22.0 }
    },
  }
}

// ============================================================================
// 3. 通用室内 / 室外地图生成器（覆盖世界其余全部地点）
// ============================================================================
function inferBiome(areaName, placeNames) {
  const s = `${areaName} ${placeNames.join(' ')}`
  if (/洞|穴|墓|葬|地底|窖/.test(s)) return 'cave'
  if (/沼|苇|泥/.test(s)) return 'marsh'
  if (/林|松|树|野|山|丘|坡/.test(s)) return 'forest'
  if (/城|市|堡|廊|楼|堂|院|殿|坊|宫|街|关/.test(s)) return 'city'
  if (/河|湖|渡|岸|桥|水|堰|闸|港/.test(s)) return 'river'
  return 'road'
}

function buildGenericIndoor(locId, placeName, areaName, worldMap, names) {
  const s = placeName + areaName
  const isCave = /洞|穴|墓|窖|狼窝/.test(s)
  const isChurch = /堂|庙|殿|祠|钟楼/.test(s)
  const isCastle = /堡|寝宫|大厅|楼梯|值夜/.test(s)
  const isInn = /客栈|饭铺|酒馆|茶|楼/.test(s)
  const W = 15, H = 12
  const floorTile = isCave ? 'cave' : isCastle ? 'marble' : isChurch ? 'chapelFloor' : 'wood'
  const wallTile = isCave ? 'inWallCave' : isCastle ? 'inWallCastle' : isChurch ? 'inWallStone' : 'inWallWood'
  const { tiles, solid } = makeRoomBase(W, H, floorTile, wallTile, 7)

  const props = []
  if (isCastle) {
    for (let y = 4; y <= 9; y++) tiles[y * W + 7] = 'carpetRoyal'
    props.push(
      { kind: 'bannerRoyal', tx: 4.5, ty: 2.9 }, { kind: 'bannerRoyal', tx: 10.5, ty: 2.9 },
      { kind: 'brazier', tx: 3.6, ty: 4.2, animated: true, glow: true },
      { kind: 'ledgerDesk', tx: 7.5, ty: 4.8 },
      { kind: 'candle', tx: 7.5, ty: 4.0, animated: true, glow: true },
    )
    solid[4 * W + 7] = 1
  } else if (isInn) {
    props.push(
      { kind: 'hearth', tx: 3.3, ty: 3.3, animated: true, glow: true },
      { kind: 'barCounter', tx: 8.6, ty: 4.8 },
      { kind: 'tavernTable', tx: 4.5, ty: 7.4 },
      { kind: 'candle', tx: 4.5, ty: 6.7, animated: true, glow: true },
      { kind: 'barrel', tx: 12.2, ty: 7.2 },
    )
    for (let x = 6; x <= 11; x++) solid[4 * W + x] = 1
    solid[7 * W + 4] = 1
  } else if (isChurch) {
    for (let y = 4; y <= 9; y++) tiles[y * W + 7] = 'carpetBlue'
    props.push(
      { kind: 'altar', tx: 7.5, ty: 3.8 },
      { kind: 'candle', tx: 5.2, ty: 3.8, animated: true, glow: true },
      { kind: 'candle', tx: 9.8, ty: 3.8, animated: true, glow: true },
      { kind: 'pew', tx: 4.2, ty: 6.8 }, { kind: 'pew', tx: 10.8, ty: 6.8 },
    )
    for (let x = 5; x <= 9; x++) solid[3 * W + x] = 1
  } else if (isCave) {
    props.push(
      { kind: 'rock', tx: 3.6, ty: 4.4 }, { kind: 'rock', tx: 11.4, ty: 4.8 },
      { kind: 'lantern', tx: 5.4, ty: 4.4, glow: true }, { kind: 'crate', tx: 10.8, ty: 7.6 },
    )
    solid[4 * W + 3] = 1; solid[4 * W + 11] = 1
  } else {
    props.push(
      { kind: 'bed', tx: 3.4, ty: 5.2 }, { kind: 'tavernTable', tx: 10.2, ty: 4.9 },
      { kind: 'candle', tx: 10.2, ty: 4.2, animated: true, glow: true },
      { kind: 'bookshelf', tx: 6.8, ty: 3.3 }, { kind: 'crate', tx: 11.2, ty: 7.8 },
    )
    solid[4 * W + 3] = 1; solid[4 * W + 10] = 1
  }

  const doors = buildIndoorDoors(locId, areaName, worldMap, names, W, H, tiles, solid)

  return finalizeMap({
    key: `indoor:${locId}`, area: areaName, subLabel: placeName, indoor: true, indoorLoc: locId,
    ambient: isCave ? 'dim' : isCastle ? 'royal' : isChurch ? 'cool' : 'warm', W, H, tiles, solid, buildings: [], props,
    places: { [locId]: { tx: 7.5, ty: 6.6, r: 5.2, name: placeName } },
    doors, exits: [], home: {}, sparkSpots: [], smokeSpots: [],
    startAt: { tx: 7.3, ty: 8.8 }, biome: isCave ? 'cave' : isCastle ? 'castle' : isChurch ? 'shrine' : 'indoor',
    particles: isCave ? ['drip'] : ['dust'], factKey: locId,
  })
}

export function buildSceneMap(locId, worldMap, names = {}, facts = new Set(), preferredZone = null) {
  if (locId === 'tut:road' || locId === 'tut:shelter') return buildTutorialMap(locId)
  if (LIUDU_INDOORS.has(locId)) return buildLiuduIndoor(locId)

  const place = worldMap?.places?.find((p) => p.id === locId)
  const areaName = place?.area ?? '柳渡'
  const pName = place?.name ?? names[locId] ?? areaName

  // 柳渡室外拆为 3 张子图
  if (areaName === '柳渡') {
    const zone = preferredZone || LIUDU_ZONE_OF[locId] || 'liudu_west'
    if (zone === 'liudu_center') return buildLiuduCenter()
    if (zone === 'liudu_river') return buildLiuduRiver(facts)
    return buildLiuduWest(facts)
  }

  // 全世界精绘地标图（覆盖其余 51 个区域 / 76 个地点）
  const landmark = buildLandmarkMap(locId, areaName, worldMap, names, facts)
  if (landmark) return landmark

  if (isIndoorPlace(locId, pName)) return buildGenericIndoor(locId, pName, areaName, worldMap, names)

  const allAreaPlaces = (worldMap?.places || []).filter((p) => p.area === areaName)
  const indoorInArea = allAreaPlaces.filter((p) => isIndoorPlace(p.id, p.name))
  const outdoorInArea = allAreaPlaces.filter((p) => !isIndoorPlace(p.id, p.name))
  const placeList = outdoorInArea.length ? outdoorInArea : [{ id: locId, name: pName }]

  const count = placeList.length + indoorInArea.length
  const W = count <= 2 ? 26 : count <= 4 ? 32 : 36
  const H = count <= 2 ? 20 : count <= 4 ? 24 : 26
  const biome = inferBiome(areaName, allAreaPlaces.map((p) => p.name))
  const R = rng(hashStr(areaName))

  const baseTile = { cave: 'cave', marsh: 'marsh', forest: 'forest', city: 'plaza', river: 'grass', road: 'grass' }[biome]
  const borderTile = { cave: 'wall', marsh: 'marshWater', forest: 'wild', city: 'castleWall', river: 'wild', road: 'wild' }[biome]
  const pathTile = { cave: 'cave', marsh: 'boardwalk', forest: 'road', city: 'cobble', river: 'road', road: 'road' }[biome]

  const tiles = new Array(W * H).fill(baseTile)
  const solid = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) { tiles[y * W + x] = borderTile; solid[y * W + x] = 1 }
  }
  if (biome === 'river') {
    for (let y = 0; y < H; y++) {
      const rx = W - 5 + Math.round(Math.sin(y * 0.3) * 0.8)
      for (let x = rx; x < W; x++) { tiles[y * W + x] = 'water'; solid[y * W + x] = 1 }
      tiles[y * W + (rx - 1)] = 'sand'
    }
  }

  const places = {}
  const cx = W / 2, cy = H / 2
  placeList.forEach((p, idx) => {
    let tx = cx, ty = cy + (indoorInArea.length ? 2 : 0)
    if (placeList.length === 2) { tx = cx + (idx === 0 ? -4.5 : 4.5); ty = cy + (idx === 0 ? 1.5 : 0.5) }
    else if (placeList.length > 2) {
      const a = (idx / placeList.length) * Math.PI * 2 - Math.PI * 0.65
      tx = cx + Math.cos(a) * (W * 0.24); ty = cy + Math.sin(a) * (H * 0.22) + 1
    }
    tx = Math.max(5, Math.min(W - (biome === 'river' ? 8 : 5), Math.round(tx * 2) / 2))
    ty = Math.max(6, Math.min(H - 5, Math.round(ty * 2) / 2))
    places[p.id] = { tx, ty, r: 2.8, name: p.name }
    paintLine(tiles, W, H, tx, ty, tx, ty, biome === 'city' ? 'cobble' : pathTile, 2.2)
  })

  const pCoords = Object.values(places)
  for (let i = 0; i < pCoords.length - 1; i++) paintLine(tiles, W, H, pCoords[i].tx, pCoords[i].ty, pCoords[i + 1].tx, pCoords[i + 1].ty, pathTile, 1.0)

  const buildings = [], doors = []
  indoorInArea.forEach((ip, idx) => {
    const bx = Math.round(cx + (idx - (indoorInArea.length - 1) / 2) * 7.5), by = 6.2
    buildings.push({ kind: /堂|庙|殿/.test(ip.name) ? 'shrine' : 'genericHouse', tx: bx, ty: by, doorTo: ip.id })
    for (let y = 3; y <= 6; y++) for (let x = bx - 2; x <= bx + 2; x++) if (x > 1 && x < W - 2) solid[y * W + x] = 1
    doors.push({ to: ip.id, tx: bx, ty: by + 0.55, label: `进 · ${ip.name}` })
    if (pCoords[0]) paintLine(tiles, W, H, pCoords[0].tx, pCoords[0].ty, bx, by + 1.2, pathTile, 0.9)
  })

  const areaIds = new Set(allAreaPlaces.map((p) => p.id))
  const outWays = (worldMap?.ways || []).filter((w) => areaIds.has(w.from) && !areaIds.has(w.to))
  const seenTo = new Set(), exits = [], usedEdge = []
  for (const w of outWays) {
    if (seenTo.has(w.to)) continue
    seenTo.add(w.to)
    const [dx, dy] = DIR_VEC[w.dir] ?? [0, 1]
    let ex = cx + dx * (W / 2 - 2.4), ey = cy + dy * (H / 2 - 2.4)
    if (biome === 'river' && ex > W - 6) ex = W - 6.2
    for (let tries = 0; tries < 10; tries++) {
      if (!usedEdge.some(([ux, uy]) => Math.hypot(ux - ex, uy - ey) < 3.4)) break
      if (Math.abs(dx) > Math.abs(dy)) ey += (tries % 2 ? 1 : -1) * 3.5
      else ex += (tries % 2 ? 1 : -1) * 3.5
      ex = Math.max(2.5, Math.min(W - 3, ex)); ey = Math.max(2.5, Math.min(H - 3, ey))
    }
    usedEdge.push([ex, ey])
    const fromP = places[w.from] ?? pCoords[0]
    paintLine(tiles, W, H, fromP.tx, fromP.ty, ex, ey, pathTile, 0.9)
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const gx = Math.round(ex) + ox, gy = Math.round(ey) + oy
      if (gx >= 0 && gy >= 0 && gx < W && gy < H && tiles[gy * W + gx] !== 'water' && tiles[gy * W + gx] !== 'marshWater') solid[gy * W + gx] = 0
    }
    const targetPlace = worldMap?.places?.find((p) => p.id === w.to)
    exits.push({ loc: w.to, from: w.from, tx: ex, ty: ey, r: 1.9, label: `往${targetPlace?.name ?? names[w.to] ?? '前路'}`, dir: w.dir, how: w.how })
  }

  const props = []
  for (const ex of exits) props.push({ kind: 'signpost', tx: ex.tx, ty: ex.ty - 0.8 })
  for (const p of pCoords) if (biome === 'city' || biome === 'cave') props.push({ kind: 'lantern', tx: p.tx - 2.2, ty: p.ty - 1.5, glow: true })
  const decoPool = {
    forest: ['pine', 'pine', 'tree', 'bush', 'rock'], marsh: ['reeds', 'reeds', 'willow', 'bush', 'fogWisp'],
    river: ['willow', 'reeds', 'bush', 'rock'], city: ['barrel', 'crate', 'bench', 'lantern'],
    cave: ['rock', 'rock', 'crate'], road: ['tree', 'bush', 'rock'],
  }[biome]
  for (let i = 0; i < 18; i++) {
    const tx = 3 + R() * (W - 6), ty = 3 + R() * (H - 6), gx = Math.floor(tx), gy = Math.floor(ty)
    if (solid[gy * W + gx] || tiles[gy * W + gx] === pathTile || tiles[gy * W + gx] === 'cobble') continue
    if (pCoords.some((p) => Math.hypot(p.tx - tx, p.ty - ty) < 3.4)) continue
    if (exits.some((e) => Math.hypot(e.tx - tx, e.ty - ty) < 3.0)) continue
    if (doors.some((d) => Math.hypot(d.tx - tx, d.ty - ty) < 3.2)) continue
    const kind = decoPool[Math.floor(R() * decoPool.length)]
    props.push({ kind, tx, ty, glow: kind === 'lantern' })
    if (['tree', 'pine', 'willow', 'rock'].includes(kind)) solid[gy * W + gx] = 1
  }

  return finalizeMap({
    key: `outdoor:${areaName}`, area: areaName, subLabel: areaName, indoor: false,
    W, H, tiles, solid, buildings, props, places, doors, exits,
    home: {}, sparkSpots: [], smokeSpots: [],
    startAt: pCoords[0] ? { tx: pCoords[0].tx, ty: pCoords[0].ty + 1.1 } : { tx: cx, ty: cy },
    biome, particles: biome === 'marsh' ? ['rain', 'mist', 'fireflies'] : ['rain'], factKey: '',
  })
}

// ============================================================================
// 4. 高性能有界二叉堆 A* 寻路（复用静态缓存数组，零 GC 抖动）
// ============================================================================
let astarCap = 0
let astarG = null
let astarPrev = null
let astarClosed = null
let astarHeapIdx = null
let astarHeapF = null

function ensureAstarBuf(size) {
  if (size <= astarCap) return
  astarCap = Math.max(size, 1600)
  astarG = new Float32Array(astarCap)
  astarPrev = new Int32Array(astarCap)
  astarClosed = new Uint8Array(astarCap)
  astarHeapIdx = new Int32Array(astarCap * 2)
  astarHeapF = new Float32Array(astarCap * 2)
}

const ASTAR_DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]

export function findPath(map, sx, sy, ex, ey) {
  const { W, H, solid } = map
  const N = W * H
  const clampX = (x) => Math.max(0, Math.min(W - 1, Math.floor(x)))
  const clampY = (y) => Math.max(0, Math.min(H - 1, Math.floor(y)))
  let gx1 = clampX(ex), gy1 = clampY(ey)
  const free = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !solid[y * W + x]

  if (!free(gx1, gy1)) {
    let best = null
    for (let r = 1; r <= 5 && !best; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        const nx = gx1 + dx, ny = gy1 + dy
        if (free(nx, ny)) { const d = Math.hypot(dx, dy); if (!best || d < best[2]) best = [nx, ny, d] }
      }
    }
    if (!best) return null
    gx1 = best[0]; gy1 = best[1]
  }

  let gx0 = clampX(sx), gy0 = clampY(sy)
  if (!free(gx0, gy0)) {
    for (let r = 1; r <= 3; r++) {
      let found = false
      for (let dy = -r; dy <= r && !found; dy++) for (let dx = -r; dx <= r && !found; dx++) {
        if (free(gx0 + dx, gy0 + dy)) { gx0 += dx; gy0 += dy; found = true }
      }
      if (found) break
    }
  }
  const start = gy0 * W + gx0, goal = gy1 * W + gx1
  if (start === goal) return [[gx1 + 0.5, gy1 + 0.5]]

  ensureAstarBuf(N)
  astarG.fill(Infinity, 0, N)
  astarPrev.fill(-1, 0, N)
  astarClosed.fill(0, 0, N)

  let heapLen = 0
  const maxHeap = astarHeapIdx.length
  const push = (idx, f) => {
    if (heapLen >= maxHeap) return
    let i = heapLen++
    astarHeapIdx[i] = idx
    astarHeapF[i] = f
    while (i > 0) {
      const p = (i - 1) >> 1
      if (astarHeapF[p] <= astarHeapF[i]) break
      const ti = astarHeapIdx[p], tf = astarHeapF[p]
      astarHeapIdx[p] = astarHeapIdx[i]; astarHeapF[p] = astarHeapF[i]
      astarHeapIdx[i] = ti; astarHeapF[i] = tf
      i = p
    }
  }
  const pop = () => {
    const top = astarHeapIdx[0]
    heapLen--
    if (heapLen > 0) {
      astarHeapIdx[0] = astarHeapIdx[heapLen]
      astarHeapF[0] = astarHeapF[heapLen]
      let i = 0
      while (true) {
        let l = (i << 1) + 1, r = l + 1, s = i
        if (l < heapLen && astarHeapF[l] < astarHeapF[s]) s = l
        if (r < heapLen && astarHeapF[r] < astarHeapF[s]) s = r
        if (s === i) break
        const ti = astarHeapIdx[i], tf = astarHeapF[i]
        astarHeapIdx[i] = astarHeapIdx[s]; astarHeapF[i] = astarHeapF[s]
        astarHeapIdx[s] = ti; astarHeapF[s] = tf
        i = s
      }
    }
    return top
  }

  astarG[start] = 0
  push(start, Math.hypot(gx0 - gx1, gy0 - gy1))
  let expanded = 0
  const maxExpansions = Math.min(N * 2, 2400)

  while (heapLen > 0 && expanded < maxExpansions) {
    const cur = pop()
    if (cur === goal) break
    if (astarClosed[cur]) continue
    astarClosed[cur] = 1
    expanded++
    const cx = cur % W, cy = (cur - cx) / W
    const curG = astarG[cur]
    for (let k = 0; k < 8; k++) {
      const [dx, dy, cost] = ASTAR_DIRS[k]
      const nx = cx + dx, ny = cy + dy
      if (!free(nx, ny)) continue
      if (dx && dy && (!free(cx + dx, cy) || !free(cx, cy + dy))) continue
      const ni = ny * W + nx
      if (astarClosed[ni]) continue
      const ng = curG + cost
      if (ng < astarG[ni]) {
        astarG[ni] = ng
        astarPrev[ni] = cur
        push(ni, ng + Math.hypot(nx - gx1, ny - gy1))
      }
    }
  }

  if (astarPrev[goal] < 0) return null
  const pts = []
  for (let c = goal; c >= 0 && c !== start; c = astarPrev[c]) pts.push([(c % W) + 0.5, Math.floor(c / W) + 0.5])
  pts.reverse()
  return pts
}

export { TILE }
