// 全世界精绘地标地图库（覆盖柳渡以外全部 51 个区域 / 76 个地点）：
// 包含银冠堡全套、银冠城（西门/药市/大教堂/金鹿/市集/南仓/北门/药市后巷/城南河沿）、
// 静湖、河东雨神庙、沿河、官道车阵、石桥巨魔、荒丘地洞、黑松林狼窝、南边沼泽群、西关外与三棵树。
// 每个地图均携带 biome / region / ambient / lights / windows / particles 元数据供渲染与演出系统消费，
// 并在末尾做碰撞与出口可通行校验。

const DIR_VEC = {
  north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0],
  up: [0.55, -0.82], down: [-0.55, 0.82], in: [0.75, 0.45], out: [-0.75, 0.45],
}

function paintLine(tiles, W, H, x0, y0, x1, y1, kind, radius = 0.9) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue
        if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= radius) {
          const cur = tiles[y * W + x]
          if (cur !== 'water' && cur !== 'marshWater' && cur !== 'waterCanal' && cur !== 'pier' && cur !== 'boardwalk' && cur !== 'bridgeStone') {
            tiles[y * W + x] = kind
          }
        }
      }
    }
  }
}

function paintRect(tiles, solid, W, H, x0, y0, x1, y1, tile, isSolid = null) {
  for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
      if (tile) tiles[y * W + x] = tile
      if (isSolid !== null) solid[y * W + x] = isSolid ? 1 : 0
    }
  }
}

function makeOutdoorBase(W, H, baseTile, borderTile) {
  const tiles = new Array(W * H).fill(baseTile)
  const solid = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) {
        tiles[y * W + x] = borderTile
        solid[y * W + x] = 1
      }
    }
  }
  return { tiles, solid }
}

function makeIndoorBase(W, H, floorTile, wallTile, doorXs = [Math.floor(W / 2)]) {
  const tiles = new Array(W * H).fill('void')
  const solid = new Uint8Array(W * H).fill(1)
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const isWall = y === 1 || y === 2 || y === H - 2 || x === 1 || x === W - 2
      tiles[y * W + x] = isWall ? wallTile : floorTile
      solid[y * W + x] = isWall ? 1 : 0
    }
  }
  for (const rawDx of doorXs) {
    const dx = Math.max(2, Math.min(W - 3, Math.round(rawDx)))
    tiles[(H - 2) * W + dx] = 'doormat'
    solid[(H - 2) * W + dx] = 0
    if (dx - 1 > 1) {
      tiles[(H - 2) * W + (dx - 1)] = 'doormat'
      solid[(H - 2) * W + (dx - 1)] = 0
    }
  }
  return { tiles, solid }
}

function placeNameOf(worldMap, names, id) {
  return worldMap?.places?.find((p) => p.id === id)?.name ?? names?.[id] ?? id.replace(/^loc:/, '')
}

// 为跨区出路自动生成防重叠出口点，并打通路面与碰撞
function buildExitsFromWays(areaIds, worldMap, names, { W, H, tiles, solid, places, pathTile = 'road', skipLocs = new Set(), anchors = {} }) {
  const outWays = (worldMap?.ways || []).filter((w) => areaIds.has(w.from) && !areaIds.has(w.to) && !skipLocs.has(w.to))
  const seen = new Set()
  const exits = []
  const used = []
  const cx = W / 2, cy = H / 2
  const pCoords = Object.values(places)

  for (const w of outWays) {
    if (seen.has(w.to)) continue
    seen.add(w.to)
    let ex, ey
    if (anchors[w.to]) {
      ;[ex, ey] = anchors[w.to]
    } else {
      const [dx, dy] = DIR_VEC[w.dir] ?? [0, 1]
      ex = cx + dx * (W / 2 - 2.3)
      ey = cy + dy * (H / 2 - 2.3)
      for (let tries = 0; tries < 14; tries++) {
        if (!used.some(([ux, uy]) => Math.hypot(ux - ex, uy - ey) < 3.4)) break
        if (Math.abs(dx) > Math.abs(dy)) ey += (tries % 2 ? 1 : -1) * 3.2
        else ex += (tries % 2 ? 1 : -1) * 3.2
        ex = Math.max(2.3, Math.min(W - 2.6, ex))
        ey = Math.max(2.5, Math.min(H - 2.4, ey))
      }
    }
    used.push([ex, ey])
    const fromP = places[w.from] ?? pCoords[0] ?? { tx: cx, ty: cy }
    paintLine(tiles, W, H, fromP.tx, fromP.ty, ex, ey, pathTile, 0.9)
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const gx = Math.round(ex) + ox, gy = Math.round(ey) + oy
        if (gx >= 0 && gy >= 0 && gx < W && gy < H) {
          const t = tiles[gy * W + gx]
          if (t !== 'water' && t !== 'marshWater' && t !== 'waterCanal') solid[gy * W + gx] = 0
        }
      }
    }
    exits.push({
      loc: w.to, from: w.from, tx: ex, ty: ey, r: 1.85,
      label: `往${placeNameOf(worldMap, names, w.to)}`, dir: w.dir, how: w.how,
    })
  }
  return exits
}

// 为室内房间自动把全部通往外界/相邻房间的出口排成多扇门（不截断！）
function buildIndoorDoors(locId, areaName, worldMap, names, W, H, tiles, solid, preferredSlots = null) {
  const waysOut = (worldMap?.ways || []).filter((w) => w.from === locId)
  const sameArea = (worldMap?.places || []).filter((p) => p.area === areaName && p.id !== locId)
  const targets = []
  const seen = new Set()
  for (const w of waysOut) {
    if (seen.has(w.to)) continue
    seen.add(w.to)
    const nm = placeNameOf(worldMap, names, w.to)
    const prefix = w.dir === 'up' ? '上楼 · ' : w.dir === 'down' ? '下楼 · ' : w.dir === 'in' ? '进入 · ' : '出门 · '
    targets.push({ to: w.to, dir: w.dir, label: `${prefix}${nm}` })
  }
  for (const p of sameArea) {
    if (seen.has(p.id)) continue
    seen.add(p.id)
    targets.push({ to: p.id, dir: 'east', label: `前往 · ${p.name}` })
  }

  const defaultSlots = [
    { tx: Math.floor(W / 2) + 0.1, ty: H - 1.9, wall: 'south' },
    { tx: W - 2.1, ty: Math.floor(H / 2) + 0.2, wall: 'east' },
    { tx: 2.1, ty: Math.floor(H / 2) + 0.2, wall: 'west' },
    { tx: Math.floor(W / 2) - 3.0, ty: H - 1.9, wall: 'south' },
    { tx: Math.floor(W / 2) + 3.2, ty: H - 1.9, wall: 'south' },
    { tx: Math.floor(W / 2) + 0.1, ty: 3.0, wall: 'north' },
  ]
  const doors = []
  targets.forEach((t, idx) => {
    const slot = (preferredSlots && preferredSlots[t.to]) || defaultSlots[idx % defaultSlots.length]
    const gx = Math.max(1, Math.min(W - 2, Math.floor(slot.tx)))
    const gy = Math.max(2, Math.min(H - 2, Math.floor(slot.ty)))
    const padTile = t.dir === 'up' || t.dir === 'down' ? (tiles[4 * W + 4] === 'wood' || tiles[4 * W + 4] === 'woodDark' ? 'stairWood' : 'stairStone') : 'doormat'
    tiles[gy * W + gx] = padTile
    solid[gy * W + gx] = 0
    // 保证门前至少一格空地
    const inX = slot.wall === 'west' ? gx + 1 : slot.wall === 'east' ? gx - 1 : gx
    const inY = slot.wall === 'south' ? gy - 1 : slot.wall === 'north' ? gy + 1 : gy
    if (inX > 1 && inX < W - 1 && inY > 2 && inY < H - 1) solid[inY * W + inX] = 0
    doors.push({ to: t.to, tx: slot.tx, ty: slot.ty, label: t.label, exitIndoor: true })
  })
  return doors
}

// 统一落地校验：确保出生点、所有地点、门、出口、发光道具元数据均安全合法
function finalizeMap(m) {
  const { W, H, solid } = m
  const clearCell = (tx, ty) => {
    const gx = Math.max(1, Math.min(W - 2, Math.floor(tx)))
    const gy = Math.max(1, Math.min(H - 2, Math.floor(ty)))
    solid[gy * W + gx] = 0
  }
  if (m.startAt) clearCell(m.startAt.tx, m.startAt.ty)
  for (const P of Object.values(m.places || {})) {
    clearCell(P.tx, P.ty)
    clearCell(P.tx, Math.min(H - 2, P.ty + 0.8))
  }
  for (const dr of m.doors || []) {
    clearCell(dr.tx, dr.ty)
    clearCell(dr.tx, dr.exitIndoor ? dr.ty - 0.8 : dr.ty + 0.85)
  }
  for (const ex of m.exits || []) {
    clearCell(ex.tx, ex.ty)
    clearCell(ex.tx + (ex.tx < W / 2 ? 0.9 : -0.9), ex.ty)
    clearCell(ex.tx, ex.ty + (ex.ty < H / 2 ? 0.9 : -0.9))
  }
  // 把带 glow 的道具自动补录到 lights 数组（去重）
  const lights = Array.isArray(m.lights) ? [...m.lights] : []
  for (const pr of m.props || []) {
    if (!pr.glow) continue
    if (lights.some((l) => Math.hypot(l.tx - pr.tx, l.ty - pr.ty) < 0.7)) continue
    const k = pr.kind
    const isFire = k === 'hearth' || k === 'furnace' || k === 'brazier' || k === 'campfire'
    const isGreen = k === 'cauldron'
    lights.push({
      tx: pr.tx, ty: pr.ty,
      kind: isGreen ? 'greenSmoke' : k,
      radius: isFire ? 48 : isGreen ? 38 : 28,
      color: isGreen ? '#6de084' : isFire ? '#ff9d3b' : '#ffd278',
      flicker: true,
    })
  }
  m.lights = lights
  m.windows = m.windows || []
  m.particles = m.particles || (m.indoor ? [] : ['rain'])
  m.smokeSpots = m.smokeSpots || []
  m.sparkSpots = m.sparkSpots || []
  m.buildings = m.buildings || []
  m.props = m.props || []
  m.doors = m.doors || []
  m.exits = m.exits || []
  m.home = m.home || {}
  return m
}

// ============================================================================
// 一、银冠堡全套（外庭 / 大厅 / 顶层寝宫 / 西侧楼梯 / 堡后 / 厨房 / 值夜室 / 马厩）
// ============================================================================
function buildCastleGate(worldMap, names, facts) {
  const W = 30, H = 22
  const { tiles, solid } = makeOutdoorBase(W, H, 'plaza', 'castleWall')
  // 中央迎宾石道与外庭湿草台阶
  paintRect(tiles, solid, W, H, 11, 8, 18, 19, 'marble', false)
  paintLine(tiles, W, H, 15, 19, 15, 21, 'cobble', 1.5)
  for (let x = 13; x <= 16; x++) { solid[20 * W + x] = 0; solid[21 * W + x] = 0 }
  // 两侧城墙花坛湿草
  paintRect(tiles, solid, W, H, 4, 11, 8, 17, 'mossStone', false)
  paintRect(tiles, solid, W, H, 21, 11, 25, 17, 'mossStone', false)
  // 堡体占位
  paintRect(tiles, solid, W, H, 9, 2, 20, 7, 'castleWall', true)
  // 通向堡后的东侧暗道
  paintLine(tiles, W, H, 18, 11, 27, 10, 'stone', 1.0)
  solid[9 * W + 28] = 0; solid[10 * W + 28] = 0; solid[11 * W + 28] = 0

  const unlockedUp = facts.has('inside_castle') || facts.has('castle_inside_by_night') || facts.has('lode_note_held')
  const doors = [
    { to: 'loc:castle_hall', tx: 15.0, ty: 8.1, label: '推门 · 进银冠堡大厅' },
  ]
  if (unlockedUp) {
    doors.push(
      { to: 'loc:castle_stair', tx: 10.6, ty: 8.2, label: '上行 · 西侧楼梯' },
      { to: 'loc:king_room', tx: 19.4, ty: 8.2, label: '登阶 · 顶层寝宫' },
    )
  }

  const places = { 'loc:castle_gate': { tx: 15.0, ty: 13.5, r: 4.5, name: '银冠堡·外庭' } }
  const skip = new Set(['loc:castle_hall', 'loc:castle_stair', 'loc:king_room'])
  const exits = buildExitsFromWays(new Set(['loc:castle_gate']), worldMap, names, {
    W, H, tiles, solid, places, pathTile: 'cobble', skipLocs: skip,
    anchors: { 'loc:silver_gate': [15.0, 20.1], 'loc:castle_backyard': [27.2, 10.2] },
  })

  const props = [
    { kind: 'brazier', tx: 11.4, ty: 8.9, animated: true, glow: true },
    { kind: 'brazier', tx: 18.6, ty: 8.9, animated: true, glow: true },
    { kind: 'brazier', tx: 11.4, ty: 17.2, animated: true, glow: true },
    { kind: 'brazier', tx: 18.6, ty: 17.2, animated: true, glow: true },
    { kind: 'bannerRoyal', tx: 7.4, ty: 6.2 },
    { kind: 'bannerRoyal', tx: 22.6, ty: 6.2 },
    { kind: 'ledgerDesk', tx: 21.8, ty: 12.6 },
    { kind: 'weaponRack', tx: 6.5, ty: 10.2 },
    { kind: 'crate', tx: 23.8, ty: 15.8 },
    { kind: 'crate', tx: 24.8, ty: 16.4 },
    { kind: 'signpost', tx: 13.2, ty: 19.3 },
    { kind: 'signpost', tx: 25.8, ty: 9.2 },
  ]
  solid[12 * W + 21] = 1; solid[12 * W + 22] = 1

  return finalizeMap({
    key: 'outdoor:银冠堡', area: '银冠堡', subLabel: '银冠堡·外庭', indoor: false,
    biome: 'castle', region: 'castle', ambient: 'royal', W, H, tiles, solid,
    buildings: [{ kind: 'castleKeep', tx: 15.0, ty: 7.8, doorTo: 'loc:castle_hall' }],
    props, places, doors, exits,
    home: {
      'char:luoen': ['loc:castle_gate', 12.5, 11.2],
      'char:doorman': ['loc:castle_gate', 16.5, 10.2],
      'char:lode': ['loc:castle_gate', 13.2, 14.5],
      'char:seville': ['loc:castle_gate', 20.5, 13.2],
    },
    startAt: { tx: 15.0, ty: 17.8 },
    particles: ['rain'],
    factKey: `cg${unlockedUp ? 1 : 0}`,
  })
}

function buildCastleHall(worldMap, names) {
  const W = 19, H = 17
  const { tiles, solid } = makeIndoorBase(W, H, 'marble', 'inWallCastle', [9])
  // 王室红金地毯长道直抵北侧高台
  paintRect(tiles, solid, W, H, 8, 5, 10, 14, 'carpetRoyal', false)
  paintRect(tiles, solid, W, H, 4, 3, 14, 5, 'stone', false)
  // 两排石柱
  for (const py of [7, 10, 13]) { solid[py * W + 5] = 1; solid[py * W + 13] = 1 }
  // 尽头长案与王座碰撞
  for (let x = 7; x <= 11; x++) solid[4 * W + x] = 1

  const doors = buildIndoorDoors('loc:castle_hall', '银冠堡·大厅', worldMap, names, W, H, tiles, solid, {
    'loc:castle_gate': { tx: 9.2, ty: 15.1, wall: 'south' },
  })
  return finalizeMap({
    key: 'indoor:loc:castle_hall', area: '银冠堡·大厅', subLabel: '银冠堡·大厅', indoor: true, indoorLoc: 'loc:castle_hall',
    biome: 'castle', region: 'castle', ambient: 'royal', W, H, tiles, solid,
    props: [
      { kind: 'archedWindow', tx: 5.0, ty: 2.8 },
      { kind: 'archedWindow', tx: 9.5, ty: 2.8 },
      { kind: 'archedWindow', tx: 14.0, ty: 2.8 },
      { kind: 'bannerRoyal', tx: 3.2, ty: 2.9 },
      { kind: 'bannerRoyal', tx: 15.8, ty: 2.9 },
      { kind: 'throne', tx: 9.5, ty: 3.8 },
      { kind: 'daisTable', tx: 9.5, ty: 5.1 },
      // 两排柱子（左排灯亮，右排灯熄，还原 a9-hall）
      { kind: 'stonePillar', tx: 5.5, ty: 7.6 }, { kind: 'stonePillar', tx: 13.5, ty: 7.6 },
      { kind: 'stonePillar', tx: 5.5, ty: 10.6 }, { kind: 'stonePillar', tx: 13.5, ty: 10.6 },
      { kind: 'stonePillar', tx: 5.5, ty: 13.6 }, { kind: 'stonePillar', tx: 13.5, ty: 13.6 },
      { kind: 'torch', tx: 4.6, ty: 7.3, animated: true, glow: true },
      { kind: 'torch', tx: 4.6, ty: 13.3, animated: true, glow: true },
      { kind: 'brazier', tx: 3.2, ty: 5.5, animated: true, glow: true },
      { kind: 'brazier', tx: 15.8, ty: 5.5, animated: true, glow: true },
    ],
    windows: [
      { tx: 5.0, ty: 3.0, w: 22, tint: 'rgba(168,196,226,0.09)' },
      { tx: 9.5, ty: 3.0, w: 24, tint: 'rgba(168,196,226,0.09)' },
      { tx: 14.0, ty: 3.0, w: 22, tint: 'rgba(168,196,226,0.09)' },
    ],
    places: { 'loc:castle_hall': { tx: 9.5, ty: 10.5, r: 6.0, name: '银冠堡·大厅' } },
    doors,
    home: { 'char:adrian': ['loc:castle_hall', 6.8, 13.5] },
    startAt: { tx: 9.5, ty: 13.8 },
    particles: ['dust'],
    factKey: 'castle_hall',
  })
}

function buildKingRoom(worldMap, names) {
  const W = 18, H = 14
  const { tiles, solid } = makeIndoorBase(W, H, 'woodDark', 'inWallCastle', [9])
  paintRect(tiles, solid, W, H, 6, 5, 11, 11, 'carpetRoyal', false)
  paintRect(tiles, solid, W, H, 12, 4, 15, 6, 'woodDark', true) // 御床占位
  solid[3 * W + 3] = 1; solid[3 * W + 4] = 1
  const doors = buildIndoorDoors('loc:king_room', '银冠堡楼上', worldMap, names, W, H, tiles, solid, {
    'loc:castle_gate': { tx: 9.1, ty: 12.1, wall: 'south' },
    'loc:castle_stair': { tx: 2.1, ty: 8.2, wall: 'west' },
  })
  return finalizeMap({
    key: 'indoor:loc:king_room', area: '银冠堡楼上', subLabel: '顶层寝宫', indoor: true, indoorLoc: 'loc:king_room',
    biome: 'castle', region: 'castle', ambient: 'royal', W, H, tiles, solid,
    props: [
      { kind: 'hearth', tx: 3.8, ty: 3.5, animated: true, glow: true },
      { kind: 'crackedPainting', tx: 8.2, ty: 2.8 },
      { kind: 'archedWindow', tx: 11.4, ty: 2.8 },
      { kind: 'archedWindow', tx: 14.8, ty: 2.8 },
      { kind: 'kingBed', tx: 13.8, ty: 6.2 },
      { kind: 'tavernTable', tx: 10.2, ty: 6.3 }, // 放着凉药碗的矮桌
      { kind: 'candle', tx: 10.2, ty: 5.5, animated: true, glow: true },
      { kind: 'bookshelf', tx: 6.0, ty: 3.4 },
      { kind: 'bannerRoyal', tx: 16.0, ty: 4.8 },
      { kind: 'bench', tx: 5.4, ty: 9.2 },
      { kind: 'candle', tx: 3.0, ty: 9.8, animated: true, glow: true },
    ],
    windows: [
      { tx: 11.4, ty: 3.0, w: 20, tint: 'rgba(176,204,230,0.09)' },
      { tx: 14.8, ty: 3.0, w: 20, tint: 'rgba(176,204,230,0.09)' },
    ],
    places: { 'loc:king_room': { tx: 8.8, ty: 8.0, r: 5.6, name: '银冠堡·顶层寝宫' } },
    doors,
    home: {
      'char:king': ['loc:king_room', 13.6, 7.2],
      'char:queen': ['loc:king_room', 7.2, 7.6],
      'char:li': ['loc:king_room', 11.2, 10.5],
    },
    startAt: { tx: 9.0, ty: 10.8 },
    particles: ['dust'],
    factKey: 'king_room',
  })
}

function buildCastleStair(worldMap, names) {
  const W = 13, H = 12
  const { tiles, solid } = makeIndoorBase(W, H, 'stone', 'inWallCastle', [6])
  paintRect(tiles, solid, W, H, 3, 3, 5, 5, 'stairStone', false)
  paintRect(tiles, solid, W, H, 8, 7, 10, 9, 'stairStone', false)
  const doors = buildIndoorDoors('loc:castle_stair', '银冠堡楼上', worldMap, names, W, H, tiles, solid, {
    'loc:castle_gate': { tx: 6.2, ty: 10.1, wall: 'south' },
    'loc:king_room': { tx: 4.0, ty: 3.1, wall: 'north' },
  })
  return finalizeMap({
    key: 'indoor:loc:castle_stair', area: '银冠堡楼上', subLabel: '西侧楼梯', indoor: true, indoorLoc: 'loc:castle_stair',
    biome: 'castle', region: 'castle', ambient: 'dim', W, H, tiles, solid,
    props: [
      { kind: 'stonePillar', tx: 6.5, ty: 6.2 },
      { kind: 'lantern', tx: 7.4, ty: 5.4, glow: true },
      { kind: 'torch', tx: 3.2, ty: 3.0, animated: true, glow: true },
      { kind: 'crate', tx: 10.2, ty: 4.2 },
    ],
    places: { 'loc:castle_stair': { tx: 6.5, ty: 7.0, r: 4.5, name: '银冠堡·西侧楼梯' } },
    doors,
    startAt: { tx: 6.5, ty: 8.8 },
    particles: ['dust'],
    factKey: 'castle_stair',
  })
}

function buildCastleBackyard(worldMap, names) {
  const W = 24, H = 17
  const { tiles, solid } = makeOutdoorBase(W, H, 'stone', 'castleWall')
  paintRect(tiles, solid, W, H, 6, 9, 17, 13, 'cobble', false)
  paintRect(tiles, solid, W, H, 8, 2, 15, 6, 'castleWall', true)
  const places = { 'loc:castle_backyard': { tx: 12.0, ty: 11.2, r: 4.0, name: '银冠堡·堡后' } }
  const doors = [{ to: 'loc:castle_kitchen', tx: 12.0, ty: 7.1, label: '推开小铁门 · 进厨房' }]
  const exits = buildExitsFromWays(new Set(['loc:castle_backyard']), worldMap, names, {
    W, H, tiles, solid, places, pathTile: 'cobble', skipLocs: new Set(['loc:castle_kitchen']),
    anchors: { 'loc:castle_gate': [2.4, 11.2] },
  })
  return finalizeMap({
    key: 'outdoor:银冠堡·堡后', area: '银冠堡·堡后', subLabel: '银冠堡·堡后', indoor: false,
    biome: 'castle', region: 'castle', ambient: 'dim', W, H, tiles, solid,
    buildings: [{ kind: 'castleRearWall', tx: 12.0, ty: 6.8, doorTo: 'loc:castle_kitchen' }],
    props: [
      { kind: 'lantern', tx: 10.0, ty: 7.2, glow: true },
      { kind: 'tarpWood', tx: 5.5, ty: 9.0 },
      { kind: 'rainBarrel', tx: 16.5, ty: 7.6 },
      { kind: 'rainBarrel', tx: 17.8, ty: 7.8 },
      { kind: 'rainBarrel', tx: 19.0, ty: 8.0 },
      { kind: 'crate', tx: 19.6, ty: 12.8 },
      { kind: 'signpost', tx: 3.6, ty: 10.0 },
    ],
    places, doors, exits,
    startAt: { tx: 12.0, ty: 11.5 },
    particles: ['rain'],
    factKey: 'castle_backyard',
  })
}

function buildCastleBackRooms(locId, worldMap, names) {
  if (locId === 'loc:castle_kitchen') {
    const W = 16, H = 13
    const { tiles, solid } = makeIndoorBase(W, H, 'forgeFloor', 'inWallCastle', [8])
    solid[3 * W + 4] = 1; solid[3 * W + 5] = 1; solid[6 * W + 8] = 1; solid[6 * W + 9] = 1
    const doors = buildIndoorDoors(locId, '银冠堡·后廊', worldMap, names, W, H, tiles, solid, {
      'loc:castle_backyard': { tx: 8.1, ty: 11.1, wall: 'south' },
      'loc:castle_watch': { tx: 13.9, ty: 6.5, wall: 'east' },
      'loc:castle_stable': { tx: 2.1, ty: 6.5, wall: 'west' },
      'loc:castle_stair': { tx: 12.0, ty: 3.1, wall: 'north' },
    })
    return finalizeMap({
      key: 'indoor:loc:castle_kitchen', area: '银冠堡·后廊', subLabel: '银冠堡·厨房', indoor: true, indoorLoc: locId,
      biome: 'castle', region: 'castle', ambient: 'hearth', W, H, tiles, solid,
      props: [
        { kind: 'kitchenStove', tx: 4.8, ty: 3.9, glow: true },
        { kind: 'hearth', tx: 8.6, ty: 3.4, animated: true, glow: true },
        { kind: 'copperRack', tx: 4.8, ty: 2.5 },
        { kind: 'tavernTable', tx: 8.5, ty: 7.0 },
        { kind: 'candle', tx: 8.5, ty: 6.2, animated: true, glow: true },
        { kind: 'barrel', tx: 3.2, ty: 9.2 }, { kind: 'crate', tx: 12.4, ty: 9.2 },
      ],
      places: { [locId]: { tx: 8.0, ty: 8.2, r: 5.0, name: '银冠堡·厨房' } },
      doors,
      home: { 'char:ji': ['loc:castle_kitchen', 6.0, 5.6] },
      startAt: { tx: 8.0, ty: 9.8 },
      particles: ['embers'],
      factKey: 'castle_kitchen',
    })
  }
  if (locId === 'loc:castle_watch') {
    const W = 15, H = 12
    const { tiles, solid } = makeIndoorBase(W, H, 'stone', 'inWallCastle', [7])
    solid[4 * W + 9] = 1; solid[4 * W + 10] = 1
    const doors = buildIndoorDoors(locId, '银冠堡·后廊', worldMap, names, W, H, tiles, solid, {
      'loc:castle_kitchen': { tx: 2.1, ty: 6.2, wall: 'west' },
      'loc:castle_stable': { tx: 7.1, ty: 10.1, wall: 'south' },
    })
    return finalizeMap({
      key: 'indoor:loc:castle_watch', area: '银冠堡·后廊', subLabel: '值夜室', indoor: true, indoorLoc: locId,
      biome: 'castle', region: 'castle', ambient: 'dim', W, H, tiles, solid,
      props: [
        { kind: 'brazier', tx: 3.6, ty: 3.9, animated: true, glow: true },
        { kind: 'dutyBoard', tx: 7.5, ty: 2.8 },
        { kind: 'cabinetLocked', tx: 11.6, ty: 3.6 },
        { kind: 'ledgerDesk', tx: 9.5, ty: 5.4 },
        { kind: 'candle', tx: 9.8, ty: 4.5, animated: true, glow: true },
        { kind: 'weaponRack', tx: 5.5, ty: 3.6 },
        { kind: 'bench', tx: 5.0, ty: 8.5 },
      ],
      places: { [locId]: { tx: 7.5, ty: 7.2, r: 4.8, name: '银冠堡·值夜室' } },
      doors,
      home: {
        'char:wei_qi': ['loc:castle_watch', 7.2, 6.2],
        'item:watch_book': ['loc:castle_watch', 9.5, 6.4],
      },
      startAt: { tx: 4.2, ty: 6.8 },
      particles: ['dust'],
      factKey: 'castle_watch',
    })
  }
  // 马厩
  const W = 16, H = 12
  const { tiles, solid } = makeIndoorBase(W, H, 'hayFloor', 'inWallWood', [8])
  solid[3 * W + 4] = 1; solid[3 * W + 8] = 1; solid[3 * W + 12] = 1
  const doors = buildIndoorDoors(locId, '银冠堡·后廊', worldMap, names, W, H, tiles, solid, {
    'loc:castle_kitchen': { tx: 13.9, ty: 6.2, wall: 'east' },
    'loc:castle_watch': { tx: 8.1, ty: 10.1, wall: 'south' },
  })
  return finalizeMap({
    key: 'indoor:loc:castle_stable', area: '银冠堡·后廊', subLabel: '银冠堡·马厩', indoor: true, indoorLoc: locId,
    biome: 'castle', region: 'castle', ambient: 'dim', W, H, tiles, solid,
    props: [
      { kind: 'stableStall', tx: 4.2, ty: 4.2 },
      { kind: 'stableStall', tx: 8.2, ty: 4.2 },
      { kind: 'stableStall', tx: 12.2, ty: 4.2 },
      { kind: 'horse', tx: 4.6, ty: 5.3 },
      { kind: 'waterTrough', tx: 11.8, ty: 8.4 },
      { kind: 'lantern', tx: 6.4, ty: 4.0, glow: true },
      { kind: 'barrel', tx: 3.2, ty: 8.6 },
    ],
    places: { [locId]: { tx: 8.0, ty: 7.2, r: 5.0, name: '银冠堡·马厩' } },
    doors,
    home: { 'char:bei_en': ['loc:castle_stable', 8.4, 6.4] },
    startAt: { tx: 8.2, ty: 8.8 },
    particles: ['dust'],
    factKey: 'castle_stable',
  })
}

// ============================================================================
// 二、银冠城主城（西门 / 药市 / 大教堂三部 / 金鹿客栈三部 / 大市集 / 药市后巷）
// ============================================================================
function buildSilverGate(worldMap, names) {
  const W = 32, H = 22
  const { tiles, solid } = makeOutdoorBase(W, H, 'stone', 'castleWall')
  paintRect(tiles, solid, W, H, 9, 8, 22, 16, 'plaza', false)
  paintLine(tiles, W, H, 16, 8, 16, 21, 'cobble', 1.4)
  paintLine(tiles, W, H, 1, 12, 30, 12, 'cobble', 1.3)
  paintRect(tiles, solid, W, H, 10, 2, 21, 7, 'castleWall', true)

  const places = { 'loc:silver_gate': { tx: 16.0, ty: 12.5, r: 4.8, name: '银冠城·西门' } }
  const doors = [
    { to: 'loc:golden_deer', tx: 25.0, ty: 8.3, label: '推门 · 金鹿客栈' },
  ]
  paintRect(tiles, solid, W, H, 22, 3, 28, 7, 'stone', true)

  const exits = buildExitsFromWays(new Set(['loc:silver_gate']), worldMap, names, {
    W, H, tiles, solid, places, pathTile: 'cobble', skipLocs: new Set(['loc:golden_deer']),
    anchors: {
      'loc:castle_gate': [16.0, 8.2],
      'loc:big_chapel': [8.0, 5.2],
      'loc:north_gate': [4.5, 4.8],
      'loc:herb_market': [29.4, 9.6],
      'loc:market_west': [29.4, 13.6],
      'loc:capital_inn': [26.5, 18.8],
      'loc:stone_bridge': [16.0, 19.8],
      'loc:post_halt': [10.0, 19.6],
      'loc:west_road': [2.6, 12.2],
    },
  })

  return finalizeMap({
    key: 'outdoor:银冠城西门', area: '银冠城西门', subLabel: '银冠城·西门', indoor: false,
    biome: 'city', region: 'silvercrown', ambient: 'cool', W, H, tiles, solid,
    buildings: [
      { kind: 'cityGate', tx: 16.0, ty: 7.6 },
      { kind: 'goldenDeerInn', tx: 25.0, ty: 7.9, doorTo: 'loc:golden_deer' },
    ],
    props: [
      { kind: 'brazier', tx: 12.5, ty: 8.6, animated: true, glow: true },
      { kind: 'brazier', tx: 19.5, ty: 8.6, animated: true, glow: true },
      { kind: 'noticeBoard', tx: 9.2, ty: 9.4 },
      { kind: 'lantern', tx: 22.0, ty: 8.5, glow: true },
      { kind: 'lantern', tx: 6.2, ty: 10.6, glow: true },
      { kind: 'barrel', tx: 11.2, ty: 15.6 },
      { kind: 'crate', tx: 20.6, ty: 15.8 },
      { kind: 'bench', tx: 12.2, ty: 11.2 },
    ],
    places, doors, exits,
    home: { 'char:beggar': ['loc:silver_gate', 11.4, 10.2] },
    smokeSpots: [[27.0, 3.0]],
    startAt: { tx: 16.0, ty: 15.5 },
    particles: ['rain'],
    factKey: 'silver_gate',
  })
}

function buildHerbMarket(worldMap, names) {
  const W = 28, H = 20
  const { tiles, solid } = makeOutdoorBase(W, H, 'cobble', 'wall')
  paintRect(tiles, solid, W, H, 6, 7, 21, 15, 'plaza', false)
  paintRect(tiles, solid, W, H, 19, 3, 24, 6, 'wall', true)
  const places = { 'loc:herb_market': { tx: 13.5, ty: 11.5, r: 4.5, name: '银冠城·药市' } }
  const doors = [{ to: 'loc:pawnshop', tx: 21.5, ty: 7.2, label: '拐进 · 药市后巷当铺' }]
  const exits = buildExitsFromWays(new Set(['loc:herb_market']), worldMap, names, {
    W, H, tiles, solid, places, pathTile: 'cobble', skipLocs: new Set(['loc:pawnshop']),
    anchors: { 'loc:silver_gate': [2.6, 11.5], 'loc:big_chapel': [13.5, 3.0] },
  })
  return finalizeMap({
    key: 'outdoor:银冠城药市', area: '银冠城药市', subLabel: '银冠城·药市', indoor: false,
    biome: 'city', region: 'silvercrown', ambient: 'cool', W, H, tiles, solid,
    buildings: [{ kind: 'pawnShop', tx: 21.5, ty: 6.8, doorTo: 'loc:pawnshop' }],
    props: [
      { kind: 'marketStallFlower', tx: 6.5, ty: 8.6 },
      { kind: 'marketStallHerb', tx: 12.5, ty: 8.8 },
      { kind: 'marketStallHerb', tx: 17.5, ty: 10.6 },
      { kind: 'marketStallHerb', tx: 10.2, ty: 14.5 },
      { kind: 'clayJar', tx: 15.2, ty: 9.0 }, { kind: 'clayJar', tx: 16.0, ty: 9.4 },
      { kind: 'ledgerDesk', tx: 17.8, ty: 14.2 },
      { kind: 'lantern', tx: 9.2, ty: 7.8, glow: true },
      { kind: 'lantern', tx: 19.6, ty: 7.8, glow: true },
      { kind: 'bench', tx: 7.2, ty: 15.2 },
      { kind: 'signpost', tx: 3.8, ty: 10.2 },
    ],
    places, doors, exits,
    home: {
      'char:ni': ['loc:herb_market', 6.8, 10.2],
      'char:cassian': ['loc:herb_market', 17.8, 15.5],
      'char:sick_mother': ['loc:herb_market', 6.4, 14.4],
      'char:sick_child': ['loc:herb_market', 7.4, 14.7],
      'item:herb_stall': ['loc:herb_market', 13.0, 10.6],
    },
    startAt: { tx: 8.2, ty: 12.0 },
    particles: ['rain'],
    factKey: 'herb_market',
  })
}

function buildCathedralComplex(locId, worldMap, names) {
  if (locId === 'loc:big_chapel') {
    const W = 19, H = 16
    const { tiles, solid } = makeIndoorBase(W, H, 'chapelFloor', 'inWallStone', [9])
    paintRect(tiles, solid, W, H, 8, 5, 10, 13, 'carpetBlue', false)
    for (let x = 7; x <= 11; x++) solid[3 * W + x] = 1
    for (const y of [7, 9, 11]) { solid[y * W + 4] = 1; solid[y * W + 5] = 1; solid[y * W + 13] = 1; solid[y * W + 14] = 1 }
    const doors = buildIndoorDoors(locId, '银冠城', worldMap, names, W, H, tiles, solid, {
      'loc:herb_market': { tx: 9.2, ty: 14.1, wall: 'south' },
      'loc:silver_gate': { tx: 6.2, ty: 14.1, wall: 'south' },
      'loc:chapel_bell': { tx: 2.1, ty: 6.2, wall: 'west' },
      'loc:chapel_cellar': { tx: 16.9, ty: 5.2, wall: 'east' },
    })
    return finalizeMap({
      key: 'indoor:loc:big_chapel', area: '银冠城', subLabel: '银冠城·大教堂', indoor: true, indoorLoc: locId,
      biome: 'shrine', region: 'silvercrown', ambient: 'cool', W, H, tiles, solid,
      props: [
        { kind: 'stainedWindow', tx: 5.5, ty: 2.8 },
        { kind: 'stainedWindow', tx: 9.5, ty: 2.8 },
        { kind: 'stainedWindow', tx: 13.5, ty: 2.8 },
        { kind: 'altar', tx: 9.5, ty: 4.1 },
        { kind: 'bookshelf', tx: 4.8, ty: 3.8 }, // 祭坛左边的书柜（直取 a1-silver）
        { kind: 'candle', tx: 7.0, ty: 4.0, animated: true, glow: true },
        { kind: 'candle', tx: 12.0, ty: 4.0, animated: true, glow: true },
        { kind: 'stonePillar', tx: 3.4, ty: 8.2 }, { kind: 'stonePillar', tx: 15.6, ty: 8.2 },
        { kind: 'pew', tx: 5.2, ty: 7.5 }, { kind: 'pew', tx: 13.8, ty: 7.5 },
        { kind: 'pew', tx: 5.2, ty: 9.5 }, { kind: 'pew', tx: 13.8, ty: 9.5 },
        { kind: 'pew', tx: 5.2, ty: 11.5 }, { kind: 'pew', tx: 13.8, ty: 11.5 },
      ],
      windows: [
        { tx: 5.5, ty: 3.0, w: 24, tint: 'rgba(130,174,232,0.12)' },
        { tx: 9.5, ty: 3.0, w: 28, tint: 'rgba(232,188,120,0.10)' },
        { tx: 13.5, ty: 3.0, w: 24, tint: 'rgba(130,174,232,0.12)' },
      ],
      places: { [locId]: { tx: 9.5, ty: 8.6, r: 5.8, name: '银冠城·大教堂' } },
      doors,
      home: { 'char:irma': ['loc:big_chapel', 8.2, 5.6] },
      startAt: { tx: 9.2, ty: 12.6 },
      particles: ['dust'],
      factKey: 'big_chapel',
    })
  }
  if (locId === 'loc:chapel_bell') {
    const W = 13, H = 12
    const { tiles, solid } = makeIndoorBase(W, H, 'woodDark', 'inWallStone', [6])
    paintRect(tiles, solid, W, H, 5, 4, 7, 6, 'woodDark', true)
    const doors = buildIndoorDoors(locId, '银冠城', worldMap, names, W, H, tiles, solid, {
      'loc:big_chapel': { tx: 6.2, ty: 10.1, wall: 'south' },
    })
    return finalizeMap({
      key: 'indoor:loc:chapel_bell', area: '银冠城', subLabel: '大教堂·钟楼', indoor: true, indoorLoc: locId,
      biome: 'shrine', region: 'silvercrown', ambient: 'dim', W, H, tiles, solid,
      props: [
        { kind: 'giantBell', tx: 6.5, ty: 6.4 },
        { kind: 'archedWindow', tx: 3.5, ty: 2.8 },
        { kind: 'archedWindow', tx: 9.5, ty: 2.8 },
        { kind: 'lantern', tx: 3.4, ty: 7.4, glow: true },
        { kind: 'crate', tx: 9.8, ty: 7.8 },
      ],
      places: { [locId]: { tx: 6.5, ty: 8.0, r: 4.5, name: '大教堂·钟楼' } },
      doors,
      home: {
        'char:bellringer': ['loc:chapel_bell', 4.6, 7.6],
        'item:bell_oil_can': ['loc:chapel_bell', 8.6, 6.8],
      },
      startAt: { tx: 6.2, ty: 8.8 },
      particles: ['dust'],
      factKey: 'chapel_bell',
    })
  }
  // 大教堂·地窖
  const W = 15, H = 12
  const { tiles, solid } = makeIndoorBase(W, H, 'stone', 'inWallStone', [7])
  solid[3 * W + 4] = 1; solid[3 * W + 7] = 1; solid[3 * W + 10] = 1
  const doors = buildIndoorDoors(locId, '银冠城', worldMap, names, W, H, tiles, solid, {
    'loc:big_chapel': { tx: 7.2, ty: 10.1, wall: 'south' },
  })
  return finalizeMap({
    key: 'indoor:loc:chapel_cellar', area: '银冠城', subLabel: '大教堂·地窖', indoor: true, indoorLoc: locId,
    biome: 'cave', region: 'silvercrown', ambient: 'dim', W, H, tiles, solid,
    props: [
      { kind: 'archiveRack', tx: 4.2, ty: 3.8 },
      { kind: 'archiveRack', tx: 7.5, ty: 3.8 },
      { kind: 'archiveRack', tx: 10.8, ty: 3.8 },
      { kind: 'ledgerDesk', tx: 10.5, ty: 7.2 },
      { kind: 'candle', tx: 10.5, ty: 6.3, animated: true, glow: true },
      { kind: 'candle', tx: 4.0, ty: 6.8, animated: true, glow: true },
      { kind: 'lockedChest', tx: 3.4, ty: 8.4 },
    ],
    places: { [locId]: { tx: 7.5, ty: 7.4, r: 4.8, name: '大教堂·地窖' } },
    doors,
    home: { 'char:a11_cellar_clerk': ['loc:chapel_cellar', 8.2, 6.8] },
    startAt: { tx: 7.2, ty: 8.8 },
    particles: ['dust'],
    factKey: 'chapel_cellar',
  })
}

function buildGoldenDeerComplex(locId, worldMap, names, facts) {
  if (locId === 'loc:golden_deer') {
    const W = 17, H = 13
    const { tiles, solid } = makeIndoorBase(W, H, 'wood', 'inWallPlaster', [8])
    paintRect(tiles, solid, W, H, 7, 5, 9, 10, 'carpet', false)
    for (let x = 5; x <= 11; x++) solid[4 * W + x] = 1
    solid[7 * W + 4] = 1; solid[7 * W + 12] = 1; solid[4 * W + 14] = 1
    const doors = buildIndoorDoors(locId, '银冠城·金鹿', worldMap, names, W, H, tiles, solid, {
      'loc:silver_gate': { tx: 8.2, ty: 11.1, wall: 'south' },
      'loc:golden_deer_landing': { tx: 14.8, ty: 4.5, wall: 'east' },
    })
    return finalizeMap({
      key: 'indoor:loc:golden_deer', area: '银冠城·金鹿', subLabel: '金鹿客栈', indoor: true, indoorLoc: locId,
      biome: 'city', region: 'silvercrown', ambient: 'warm', W, H, tiles, solid,
      props: [
        { kind: 'hearth', tx: 3.3, ty: 3.4, animated: true, glow: true },
        { kind: 'barCounter', tx: 8.4, ty: 4.8 },
        { kind: 'tavernTable', tx: 4.5, ty: 7.8 },
        { kind: 'candle', tx: 4.5, ty: 7.0, animated: true, glow: true },
        { kind: 'tavernTable', tx: 12.2, ty: 7.8 },
        { kind: 'candle', tx: 12.2, ty: 7.0, animated: true, glow: true },
        { kind: 'tavernTable', tx: 13.4, ty: 9.6 }, // 最里面那张桌子
        { kind: 'barrel', tx: 2.8, ty: 9.6 },
      ],
      places: { [locId]: { tx: 8.2, ty: 7.8, r: 5.5, name: '银冠城·金鹿客栈' } },
      doors,
      home: {
        'char:golden_deer_keeper': ['loc:golden_deer', 8.4, 3.8],
        'char:chip': ['loc:golden_deer', 6.2, 6.8],
        'char:corner_table': ['loc:golden_deer', 14.2, 9.6],
      },
      startAt: { tx: 8.2, ty: 9.8 },
      particles: ['embers'],
      factKey: 'golden_deer',
    })
  }
  if (locId === 'loc:golden_deer_landing') {
    const W = 16, H = 9
    const { tiles, solid } = makeIndoorBase(W, H, 'wood', 'inWallPlaster', [3])
    paintRect(tiles, solid, W, H, 3, 4, 13, 5, 'carpet', false)
    const rented = facts.has('inn_room_rented')
    const doors = buildIndoorDoors(locId, '银冠城·金鹿楼上', worldMap, names, W, H, tiles, solid, {
      'loc:golden_deer': { tx: 3.2, ty: 7.1, wall: 'south' },
      'loc:golden_deer_room': { tx: 11.2, ty: 3.1, wall: 'north' },
    })
    return finalizeMap({
      key: 'indoor:loc:golden_deer_landing', area: '银冠城·金鹿楼上', subLabel: '金鹿·二楼走廊', indoor: true, indoorLoc: locId,
      biome: 'city', region: 'silvercrown', ambient: 'dim', W, H, tiles, solid,
      props: [
        { kind: 'archedWindow', tx: 14.0, ty: 3.0 },
        { kind: 'bannerWall', tx: 13.0, ty: 3.2 },
        { kind: 'lantern', tx: 6.2, ty: 3.3, glow: true },
        { kind: 'candle', tx: 11.2, ty: 3.3, animated: true, glow: true }, // 第三扇门透出的微光
        { kind: 'crate', tx: 4.8, ty: 3.6 },
      ],
      places: { [locId]: { tx: 8.2, ty: 5.0, r: 4.5, name: '金鹿客栈·二楼走廊' } },
      doors,
      startAt: { tx: 4.6, ty: 5.4 },
      factKey: `gdl${rented ? 1 : 0}`,
    })
  }
  // 客房
  const W = 13, H = 10
  const { tiles, solid } = makeIndoorBase(W, H, 'woodDark', 'inWallPlaster', [6])
  solid[4 * W + 3] = 1; solid[5 * W + 3] = 1; solid[4 * W + 9] = 1
  const doors = buildIndoorDoors(locId, '银冠城·金鹿客房', worldMap, names, W, H, tiles, solid, {
    'loc:golden_deer_landing': { tx: 6.2, ty: 8.1, wall: 'south' },
    'loc:golden_deer': { tx: 10.8, ty: 5.5, wall: 'east' },
  })
  return finalizeMap({
    key: 'indoor:loc:golden_deer_room', area: '银冠城·金鹿客房', subLabel: '金鹿·楼上那间', indoor: true, indoorLoc: locId,
    biome: 'city', region: 'silvercrown', ambient: 'dim', W, H, tiles, solid,
    props: [
      { kind: 'bed', tx: 3.4, ty: 5.2 },
      { kind: 'archedWindow', tx: 7.2, ty: 2.8 },
      { kind: 'tavernTable', tx: 9.4, ty: 4.8 },
      { kind: 'candle', tx: 9.4, ty: 4.0, animated: true, glow: true },
      { kind: 'bench', tx: 9.4, ty: 6.8 },
    ],
    places: { [locId]: { tx: 6.5, ty: 5.8, r: 4.5, name: '金鹿客栈·楼上那间' } },
    doors,
    startAt: { tx: 6.2, ty: 7.0 },
    factKey: 'golden_deer_room',
  })
}

function buildSilverMarket(locId, worldMap, names) {
  if (locId === 'loc:market_butcher') {
    const W = 14, H = 11
    const { tiles, solid } = makeIndoorBase(W, H, 'stone', 'inWallBrick', [7])
    solid[4 * W + 5] = 1; solid[4 * W + 10] = 1
    const doors = buildIndoorDoors(locId, '银冠城市集', worldMap, names, W, H, tiles, solid, {
      'loc:market_west': { tx: 7.1, ty: 9.1, wall: 'south' },
      'loc:market_fountain': { tx: 11.8, ty: 6.0, wall: 'east' },
    })
    return finalizeMap({
      key: 'indoor:loc:market_butcher', area: '银冠城市集', subLabel: '银冠城·肉铺', indoor: true, indoorLoc: locId,
      biome: 'city', region: 'silvercrown', ambient: 'warm', W, H, tiles, solid,
      props: [
        { kind: 'butcherBlock', tx: 5.5, ty: 4.8 },
        { kind: 'waterTrough', tx: 3.5, ty: 7.2 },
        { kind: 'livestockPen', tx: 10.2, ty: 4.6 },
        { kind: 'lantern', tx: 7.5, ty: 3.4, glow: true },
        { kind: 'barrel', tx: 11.2, ty: 8.0 },
      ],
      places: { [locId]: { tx: 7.0, ty: 6.8, r: 4.6, name: '银冠城·肉铺' } },
      doors,
      home: {
        'char:greta': ['loc:market_butcher', 5.6, 6.2],
        'item:pig': ['loc:market_butcher', 10.4, 5.4],
      },
      startAt: { tx: 7.1, ty: 8.0 },
      factKey: 'market_butcher',
    })
  }
  if (locId === 'loc:cooper') {
    const W = 14, H = 11
    const { tiles, solid } = makeIndoorBase(W, H, 'wood', 'inWallWood', [7])
    solid[3 * W + 4] = 1; solid[3 * W + 10] = 1
    const doors = buildIndoorDoors(locId, '银冠城市集', worldMap, names, W, H, tiles, solid, {
      'loc:market_east': { tx: 7.1, ty: 9.1, wall: 'south' },
      'loc:market_fountain': { tx: 2.1, ty: 6.0, wall: 'west' },
    })
    return finalizeMap({
      key: 'indoor:loc:cooper', area: '银冠城市集', subLabel: '银冠城·箍桶铺', indoor: true, indoorLoc: locId,
      biome: 'city', region: 'silvercrown', ambient: 'warm', W, H, tiles, solid,
      props: [
        { kind: 'barrelStack', tx: 4.2, ty: 4.4 },
        { kind: 'barrelStack', tx: 10.2, ty: 4.4 },
        { kind: 'catNap', tx: 4.2, ty: 3.2 },
        { kind: 'barrel', tx: 3.2, ty: 7.8 }, { kind: 'barrel', tx: 11.0, ty: 7.8 },
        { kind: 'lantern', tx: 7.2, ty: 3.4, glow: true },
        { kind: 'crate', tx: 7.2, ty: 5.0 },
      ],
      places: { [locId]: { tx: 7.0, ty: 6.8, r: 4.6, name: '银冠城·箍桶铺' } },
      doors,
      home: {
        'char:ende': ['loc:cooper', 6.8, 6.0],
        'item:barrels': ['loc:cooper', 9.8, 6.6],
      },
      startAt: { tx: 7.1, ty: 8.0 },
      factKey: 'cooper',
    })
  }
  // 室外：银冠城大市集（市集西头 + 广场喷泉 + 市集东头 + 肉铺/箍桶铺推门）
  const W = 32, H = 22
  const { tiles, solid } = makeOutdoorBase(W, H, 'cobble', 'wall')
  paintRect(tiles, solid, W, H, 10, 9, 21, 17, 'plaza', false)
  paintRect(tiles, solid, W, H, 6, 3, 12, 7, 'cobble', true)
  paintRect(tiles, solid, W, H, 19, 3, 25, 7, 'cobble', true)
  solid[12 * W + 15] = 1; solid[12 * W + 16] = 1 // 喷泉占位

  const places = {
    'loc:market_west': { tx: 8.0, ty: 13.0, r: 3.4, name: '市集西头' },
    'loc:market_fountain': { tx: 16.0, ty: 14.5, r: 3.5, name: '广场喷泉' },
    'loc:market_east': { tx: 24.0, ty: 13.0, r: 3.4, name: '市集东头' },
  }
  const doors = [
    { to: 'loc:market_butcher', tx: 9.0, ty: 8.1, label: '进 · 肉铺' },
    { to: 'loc:cooper', tx: 22.0, ty: 8.1, label: '进 · 箍桶铺' },
  ]
  const areaIds = new Set(['loc:market_west', 'loc:market_east', 'loc:market_fountain', 'loc:market_butcher', 'loc:cooper'])
  const exits = buildExitsFromWays(areaIds, worldMap, names, {
    W, H, tiles, solid, places, pathTile: 'cobble',
    anchors: { 'loc:silver_gate': [2.6, 13.0], 'loc:south_watergate': [24.0, 19.8] },
  })
  return finalizeMap({
    key: 'outdoor:银冠城市集', area: '银冠城市集', subLabel: '银冠城·大市集', indoor: false,
    biome: 'city', region: 'silvercrown', ambient: 'cool', W, H, tiles, solid,
    buildings: [
      { kind: 'butcherShop', tx: 9.0, ty: 7.7, doorTo: 'loc:market_butcher' },
      { kind: 'cooperShop', tx: 22.0, ty: 7.7, doorTo: 'loc:cooper' },
    ],
    props: [
      { kind: 'fountainProp', tx: 16.0, ty: 13.0 },
      { kind: 'marketStallCloth', tx: 7.2, ty: 10.6 },
      { kind: 'marketStallJunk', tx: 25.0, ty: 10.6 },
      { kind: 'saltCart', tx: 26.8, ty: 15.2 },
      { kind: 'lantern', tx: 13.2, ty: 9.2, glow: true },
      { kind: 'lantern', tx: 18.8, ty: 9.2, glow: true },
      { kind: 'bench', tx: 12.6, ty: 16.5 }, { kind: 'bench', tx: 19.4, ty: 16.5 },
      { kind: 'crate', tx: 5.5, ty: 16.2 },
    ],
    places, doors, exits,
    home: {
      'char:lu': ['loc:market_west', 7.4, 12.0],
      'char:tim': ['loc:market_fountain', 14.5, 14.6],
      'item:fountain': ['loc:market_fountain', 16.0, 13.8],
      'char:rop': ['loc:market_east', 24.8, 12.0],
      'item:cage': ['loc:market_east', 26.2, 13.5],
    },
    startAt: { tx: 8.0, ty: 14.2 },
    particles: ['rain'],
    factKey: 'silver_market',
  })
}

function buildPawnLane(locId, worldMap, names) {
  if (locId === 'loc:pawnshop') {
    const W = 15, H = 11
    const { tiles, solid } = makeIndoorBase(W, H, 'woodDark', 'inWallStone', [7])
    for (let x = 4; x <= 10; x++) solid[4 * W + x] = 1
    const doors = buildIndoorDoors(locId, '银冠城·药市后巷', worldMap, names, W, H, tiles, solid, {
      'loc:herb_market': { tx: 7.1, ty: 9.1, wall: 'south' },
      'loc:back_lane': { tx: 12.9, ty: 6.2, wall: 'east' },
    })
    return finalizeMap({
      key: 'indoor:loc:pawnshop', area: '银冠城·药市后巷', subLabel: '药市后巷·当铺', indoor: true, indoorLoc: locId,
      biome: 'city', region: 'silvercrown', ambient: 'dim', W, H, tiles, solid,
      props: [
        { kind: 'pawnCounter', tx: 7.5, ty: 5.0 },
        { kind: 'dutyBoard', tx: 3.4, ty: 2.9 },
        { kind: 'lockedChest', tx: 11.4, ty: 3.7 },
        { kind: 'lantern', tx: 4.2, ty: 4.5, glow: true },
        { kind: 'lantern', tx: 10.8, ty: 4.5, glow: true },
      ],
      places: { [locId]: { tx: 7.5, ty: 7.0, r: 4.6, name: '药市后巷·当铺' } },
      doors,
      home: {
        'char:pawnbroker': ['loc:pawnshop', 7.5, 3.8],
        'char:cui_sao': ['loc:pawnshop', 5.6, 6.4],
        'char:lao_kuang': ['loc:pawnshop', 9.4, 6.4],
      },
      startAt: { tx: 7.1, ty: 8.0 },
      factKey: 'pawnshop',
    })
  }
  const W = 22, H = 16
  const { tiles, solid } = makeOutdoorBase(W, H, 'cobble', 'wall')
  paintRect(tiles, solid, W, H, 6, 3, 11, 6, 'cobble', true)
  paintRect(tiles, solid, W, H, 11, 8, 18, 12, 'mud', false)
  const places = { 'loc:back_lane': { tx: 14.0, ty: 10.5, r: 3.5, name: '药市后巷·深处' } }
  const doors = [{ to: 'loc:pawnshop', tx: 8.5, ty: 7.1, label: '进 · 当铺' }]
  const exits = buildExitsFromWays(new Set(['loc:pawnshop', 'loc:back_lane']), worldMap, names, {
    W, H, tiles, solid, places, pathTile: 'cobble',
    anchors: { 'loc:herb_market': [2.6, 10.5] },
  })
  return finalizeMap({
    key: 'outdoor:银冠城·药市后巷', area: '银冠城·药市后巷', subLabel: '药市后巷', indoor: false,
    biome: 'city', region: 'silvercrown', ambient: 'dim', W, H, tiles, solid,
    buildings: [{ kind: 'pawnShop', tx: 8.5, ty: 6.7, doorTo: 'loc:pawnshop' }],
    props: [
      { kind: 'herbFurnace', tx: 15.6, ty: 8.4, animated: true, glow: true },
      { kind: 'marketStallHerb', tx: 16.5, ty: 11.4 },
      { kind: 'clayJar', tx: 18.8, ty: 8.6 },
      { kind: 'barrel', tx: 12.2, ty: 7.2 },
    ],
    places, doors, exits,
    home: {
      'char:pinner': ['loc:back_lane', 14.2, 9.6],
      'item:pin_blank': ['loc:back_lane', 16.2, 10.2],
    },
    startAt: { tx: 10.8, ty: 10.5 },
    particles: ['rain'],
    factKey: 'back_lane',
  })
}

// ============================================================================
// 三、银冠城南仓群、北门群、城南河沿与南塘
// ============================================================================
function buildGranaryCluster(locId, areaName, worldMap, names) {
  if (locId === 'loc:capital_inn') {
    const W = 28, H = 20
    const { tiles, solid } = makeOutdoorBase(W, H, 'cobble', 'wall')
    paintRect(tiles, solid, W, H, 8, 9, 21, 16, 'mud', false)
    paintRect(tiles, solid, W, H, 10, 2, 18, 7, 'cobble', true)
    const places = { [locId]: { tx: 14.5, ty: 12.2, r: 4.5, name: '南仓车马店' } }
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'cobble',
      anchors: {
        'loc:silver_gate': [2.6, 10.0],
        'loc:south_alley': [25.4, 11.5],
        'loc:salt_store': [22.0, 4.5],
        'loc:jiang_yard': [6.5, 17.5],
      },
    })
    return finalizeMap({
      key: 'outdoor:银冠城南仓', area: '银冠城南仓', subLabel: '南仓车马店', indoor: false,
      biome: 'city', region: 'silvercrown', ambient: 'warm', W, H, tiles, solid,
      buildings: [{ kind: 'granaryLodge', tx: 14.0, ty: 7.4 }],
      props: [
        { kind: 'brazier', tx: 10.4, ty: 8.6, animated: true, glow: true },
        { kind: 'brazier', tx: 18.2, ty: 8.6, animated: true, glow: true },
        { kind: 'saltCart', tx: 12.0, ty: 16.4 },
        { kind: 'saltCart', tx: 18.5, ty: 16.4 },
        { kind: 'crate', tx: 7.4, ty: 8.4 }, { kind: 'barrel', tx: 21.6, ty: 8.8 },
      ],
      places, exits,
      home: {
        'char:tong_sao': ['loc:capital_inn', 14.0, 8.6],
        'char:cang_li': ['loc:capital_inn', 17.0, 10.6],
        'char:song_che': ['loc:capital_inn', 11.6, 13.8],
        'char:zhou_mazi': ['loc:capital_inn', 17.6, 13.8],
        'char:jiang_sao': ['loc:capital_inn', 9.2, 12.0],
        'item:scale': ['loc:capital_inn', 14.6, 11.8],
        'item:salt_carts': ['loc:capital_inn', 15.2, 16.2],
      },
      smokeSpots: [[16.4, 3.0]],
      startAt: { tx: 14.5, ty: 14.2 },
      particles: ['rain'],
      factKey: 'capital_inn',
    })
  }
  if (areaName === '银冠城·南仓巷') {
    const W = 28, H = 20
    const { tiles, solid } = makeOutdoorBase(W, H, 'cobble', 'wall')
    paintRect(tiles, solid, W, H, 16, 10, 24, 16, 'road', false) // 蒋嫂小院
    paintRect(tiles, solid, W, H, 5, 3, 10, 6, 'cobble', true)
    paintRect(tiles, solid, W, H, 15, 3, 21, 6, 'cobble', true)
    const places = {
      'loc:south_alley': { tx: 9.5, ty: 11.5, r: 3.6, name: '银冠城·南仓口' },
      'loc:jiang_yard': { tx: 20.5, ty: 13.5, r: 3.4, name: '蒋嫂家的小院' },
    }
    const doors = [
      { to: 'loc:eatery', tx: 7.5, ty: 7.2, label: '进 · 南仓饭铺' },
      { to: 'loc:salt_shop', tx: 18.0, ty: 7.2, label: '进 · 南仓盐行' },
    ]
    const exits = buildExitsFromWays(new Set(['loc:south_alley', 'loc:jiang_yard']), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'cobble', skipLocs: new Set(['loc:eatery', 'loc:salt_shop']),
      anchors: { 'loc:capital_inn': [2.6, 11.5], 'loc:back_alley': [25.4, 8.8] },
    })
    return finalizeMap({
      key: 'outdoor:银冠城·南仓巷', area: '银冠城·南仓巷', subLabel: '南仓巷', indoor: false,
      biome: 'city', region: 'silvercrown', ambient: 'cool', W, H, tiles, solid,
      buildings: [
        { kind: 'eateryShop', tx: 7.5, ty: 6.8, doorTo: 'loc:eatery' },
        { kind: 'saltWarehouse', tx: 18.0, ty: 6.8, doorTo: 'loc:salt_shop' },
      ],
      props: [
        { kind: 'radishRack', tx: 22.8, ty: 11.6 },
        { kind: 'clayJar', tx: 18.2, ty: 15.6 }, { kind: 'clayJar', tx: 19.2, ty: 15.8 },
        { kind: 'wellCapped', tx: 23.0, ty: 15.2 },
        { kind: 'lantern', tx: 10.6, ty: 7.6, glow: true },
        { kind: 'bench', tx: 6.0, ty: 14.8 },
      ],
      places, doors, exits,
      home: {
        'char:dou_po': ['loc:south_alley', 6.8, 12.2],
        'char:tiao_dan': ['loc:south_alley', 12.0, 11.2],
        'char:jiang_man': ['loc:jiang_yard', 20.5, 13.0],
      },
      startAt: { tx: 9.5, ty: 12.5 },
      particles: ['rain'],
      factKey: 'south_alley',
    })
  }
  if (locId === 'loc:back_alley') {
    const W = 24, H = 15
    const { tiles, solid } = makeOutdoorBase(W, H, 'cobble', 'wall')
    paintRect(tiles, solid, W, H, 3, 6, 20, 10, 'mud', false)
    const places = { [locId]: { tx: 12.0, ty: 8.5, r: 4.0, name: '南仓后巷' } }
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'cobble',
      anchors: { 'loc:south_alley': [2.6, 8.5], 'loc:salt_store': [12.0, 3.2], 'loc:eatery': [21.4, 8.5] },
    })
    return finalizeMap({
      key: 'outdoor:银冠城·后巷', area: '银冠城·后巷', subLabel: '南仓后巷', indoor: false,
      biome: 'city', region: 'silvercrown', ambient: 'dim', W, H, tiles, solid,
      props: [
        { kind: 'clayJar', tx: 6.2, ty: 5.5 }, { kind: 'clayJar', tx: 7.2, ty: 5.6 },
        { kind: 'crate', tx: 16.5, ty: 5.5 }, { kind: 'barrel', tx: 17.8, ty: 5.7 },
        { kind: 'lantern', tx: 19.6, ty: 6.5, glow: true },
        { kind: 'noticeBoard', tx: 9.8, ty: 5.3 },
      ],
      places, exits,
      startAt: { tx: 10.0, ty: 8.5 },
      particles: ['rain'],
      factKey: 'back_alley',
    })
  }
  if (locId === 'loc:eatery') {
    const W = 16, H = 12
    const { tiles, solid } = makeIndoorBase(W, H, 'wood', 'inWallPlaster', [8])
    solid[4 * W + 6] = 1; solid[4 * W + 7] = 1; solid[7 * W + 4] = 1; solid[7 * W + 11] = 1
    const doors = buildIndoorDoors(locId, '银冠城·饭铺', worldMap, names, W, H, tiles, solid, {
      'loc:south_alley': { tx: 8.1, ty: 10.1, wall: 'south' },
      'loc:back_alley': { tx: 13.8, ty: 5.8, wall: 'east' },
    })
    return finalizeMap({
      key: 'indoor:loc:eatery', area: '银冠城·饭铺', subLabel: '南仓饭铺', indoor: true, indoorLoc: locId,
      biome: 'city', region: 'silvercrown', ambient: 'warm', W, H, tiles, solid,
      props: [
        { kind: 'hearth', tx: 3.3, ty: 3.4, animated: true, glow: true },
        { kind: 'eateryPot', tx: 7.5, ty: 4.5, glow: true },
        { kind: 'tavernTable', tx: 4.4, ty: 7.6 },
        { kind: 'tavernTable', tx: 11.4, ty: 7.6 },
        { kind: 'candle', tx: 4.4, ty: 6.9, animated: true, glow: true },
        { kind: 'candle', tx: 11.4, ty: 6.9, animated: true, glow: true },
        { kind: 'bench', tx: 4.4, ty: 9.0 }, { kind: 'bench', tx: 11.4, ty: 9.0 },
      ],
      places: { [locId]: { tx: 8.0, ty: 7.2, r: 5.2, name: '银冠城·南仓饭铺' } },
      doors,
      home: {
        'char:han_sao': ['loc:eatery', 7.5, 3.6],
        'char:old_soup': ['loc:eatery', 3.4, 7.6],
        'char:a_gui': ['loc:eatery', 10.2, 7.6],
        'char:xiao_liu': ['loc:eatery', 12.6, 7.6],
        'char:da_shun': ['loc:eatery', 11.4, 6.2],
      },
      startAt: { tx: 8.0, ty: 8.8 },
      particles: ['embers'],
      factKey: 'eatery',
    })
  }
  if (locId === 'loc:salt_shop') {
    const W = 15, H = 11
    const { tiles, solid } = makeIndoorBase(W, H, 'saltFloor', 'inWallWood', [7])
    for (let x = 5; x <= 10; x++) solid[4 * W + x] = 1
    const doors = buildIndoorDoors(locId, '银冠城·盐行', worldMap, names, W, H, tiles, solid, {
      'loc:south_alley': { tx: 7.1, ty: 9.1, wall: 'south' },
    })
    return finalizeMap({
      key: 'indoor:loc:salt_shop', area: '银冠城·盐行', subLabel: '南仓盐行', indoor: true, indoorLoc: locId,
      biome: 'city', region: 'silvercrown', ambient: 'warm', W, H, tiles, solid,
      props: [
        { kind: 'barCounter', tx: 7.5, ty: 4.8 },
        { kind: 'dutyBoard', tx: 7.5, ty: 2.7 },
        { kind: 'saltBin', tx: 3.6, ty: 7.6 },
        { kind: 'saltBin', tx: 7.5, ty: 7.6 },
        { kind: 'saltBin', tx: 11.4, ty: 7.6 },
        { kind: 'lantern', tx: 4.2, ty: 4.2, glow: true },
      ],
      places: { [locId]: { tx: 7.5, ty: 6.4, r: 4.8, name: '银冠城·南仓盐行' } },
      doors,
      home: {
        'char:qian_si': ['loc:salt_shop', 7.5, 3.8],
        'item:shop_scale': ['loc:salt_shop', 8.8, 5.4],
      },
      startAt: { tx: 7.1, ty: 8.0 },
      factKey: 'salt_shop',
    })
  }
  // 盐仓
  const W = 16, H = 12
  const { tiles, solid } = makeIndoorBase(W, H, 'saltFloor', 'inWallBrick', [8])
  solid[3 * W + 4] = 1; solid[3 * W + 8] = 1; solid[3 * W + 12] = 1
  const doors = buildIndoorDoors(locId, '银冠城·盐仓', worldMap, names, W, H, tiles, solid, {
    'loc:capital_inn': { tx: 8.1, ty: 10.1, wall: 'south' },
    'loc:back_alley': { tx: 2.1, ty: 6.2, wall: 'west' },
  })
  return finalizeMap({
    key: 'indoor:loc:salt_store', area: '银冠城·盐仓', subLabel: '南仓盐仓', indoor: true, indoorLoc: locId,
    biome: 'city', region: 'silvercrown', ambient: 'dim', W, H, tiles, solid,
    props: [
      { kind: 'saltBay', tx: 4.2, ty: 4.2 },
      { kind: 'saltBay', tx: 8.2, ty: 4.2 },
      { kind: 'saltBay', tx: 12.2, ty: 4.2 },
      { kind: 'saltBin', tx: 12.2, ty: 7.8 },
      { kind: 'lantern', tx: 6.2, ty: 4.6, glow: true },
      { kind: 'crate', tx: 3.6, ty: 8.2 },
    ],
    places: { [locId]: { tx: 8.0, ty: 7.2, r: 5.0, name: '银冠城·南仓盐仓' } },
    doors,
    home: {
      'char:lao_ge': ['loc:salt_store', 6.5, 6.8],
      'item:store_marks': ['loc:salt_store', 4.0, 5.5],
      'item:this_years_bay': ['loc:salt_store', 11.5, 5.8],
    },
    startAt: { tx: 8.1, ty: 8.8 },
    particles: ['dust'],
    factKey: 'salt_store',
  })
}

function buildNorthGateCluster(locId, areaName, worldMap, names) {
  if (locId === 'loc:north_watch') {
    const W = 13, H = 10
    const { tiles, solid } = makeIndoorBase(W, H, 'woodDark', 'inWallWood', [6])
    solid[4 * W + 9] = 1
    const doors = buildIndoorDoors(locId, '银冠城北门', worldMap, names, W, H, tiles, solid, {
      'loc:north_gate': { tx: 6.1, ty: 8.1, wall: 'south' },
    })
    return finalizeMap({
      key: 'indoor:loc:north_watch', area: '银冠城北门', subLabel: '北门·巡夜棚', indoor: true, indoorLoc: locId,
      biome: 'city', region: 'silvercrown', ambient: 'dim', W, H, tiles, solid,
      props: [
        { kind: 'bed', tx: 3.4, ty: 5.2 },
        { kind: 'ledgerDesk', tx: 9.2, ty: 4.8 },
        { kind: 'lantern', tx: 9.2, ty: 4.0, glow: true },
        { kind: 'crate', tx: 9.8, ty: 7.0 },
      ],
      places: { [locId]: { tx: 6.5, ty: 6.0, r: 4.5, name: '北门·巡夜棚' } },
      doors,
      home: { 'char:qi_watch': ['loc:north_watch', 7.4, 5.4] },
      startAt: { tx: 6.1, ty: 7.0 },
      factKey: 'north_watch',
    })
  }
  if (areaName === '银冠城北门') {
    const W = 26, H = 19
    const { tiles, solid } = makeOutdoorBase(W, H, 'stone', 'castleWall')
    paintRect(tiles, solid, W, H, 10, 7, 16, 17, 'mud', false)
    paintRect(tiles, solid, W, H, 8, 2, 18, 6, 'castleWall', true)
    paintRect(tiles, solid, W, H, 19, 8, 23, 11, 'stone', true)
    const places = { 'loc:north_gate': { tx: 13.0, ty: 12.2, r: 4.0, name: '银冠城·北门' } }
    const doors = [{ to: 'loc:north_watch', tx: 21.0, ty: 11.6, label: '钻进 · 巡夜棚' }]
    const exits = buildExitsFromWays(new Set(['loc:north_gate', 'loc:north_watch']), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'mud',
      anchors: { 'loc:north_wall': [13.0, 7.2], 'loc:silver_gate': [13.0, 17.2] },
    })
    return finalizeMap({
      key: 'outdoor:银冠城北门', area: '银冠城北门', subLabel: '银冠城·北门', indoor: false,
      biome: 'city', region: 'silvercrown', ambient: 'dim', W, H, tiles, solid,
      buildings: [
        { kind: 'cityGate', tx: 13.0, ty: 6.8 },
        { kind: 'watchShed', tx: 21.0, ty: 11.2, doorTo: 'loc:north_watch' },
      ],
      props: [
        { kind: 'brazier', tx: 9.8, ty: 7.8, animated: true, glow: true },
        { kind: 'brazier', tx: 16.2, ty: 7.8, animated: true, glow: true },
        { kind: 'crate', tx: 6.2, ty: 10.6 }, { kind: 'barrel', tx: 7.2, ty: 11.4 },
      ],
      places, doors, exits,
      home: {
        'char:ge_liu': ['loc:north_gate', 11.4, 9.6],
        'item:north_stone': ['loc:north_gate', 13.0, 8.6],
        'item:north_bundle': ['loc:north_gate', 15.2, 9.8],
      },
      startAt: { tx: 13.0, ty: 14.5 },
      particles: ['rain'],
      factKey: 'north_gate',
    })
  }
  // 北门外（墙根难民棚 + 空营塌囤）
  const W = 28, H = 19
  const { tiles, solid } = makeOutdoorBase(W, H, 'wild', 'wild')
  paintRect(tiles, solid, W, H, 2, 2, 25, 3, 'castleWall', true)
  paintRect(tiles, solid, W, H, 4, 7, 23, 14, 'mud', false)
  paintRect(tiles, solid, W, H, 15, 8, 24, 15, 'road', false)
  const places = {
    'loc:north_wall': { tx: 8.5, ty: 10.2, r: 3.4, name: '北门·墙根' },
    'loc:north_camp': { tx: 19.5, ty: 11.5, r: 3.6, name: '北门外·空营' },
  }
  const exits = buildExitsFromWays(new Set(['loc:north_wall', 'loc:north_camp']), worldMap, names, {
    W, H, tiles, solid, places, pathTile: 'mud',
    anchors: { 'loc:north_gate': [13.5, 4.5] },
  })
  return finalizeMap({
    key: 'outdoor:北门外', area: '北门外', subLabel: '北门外', indoor: false,
    biome: 'ruins', region: 'silvercrown', ambient: 'dim', W, H, tiles, solid,
    buildings: [
      { kind: 'shanty', tx: 6.5, ty: 7.4 },
      { kind: 'shanty', tx: 10.5, ty: 7.4 },
      { kind: 'siloRuined', tx: 18.0, ty: 8.4 },
      { kind: 'siloRuined', tx: 22.5, ty: 8.4 },
      { kind: 'siloRuined', tx: 22.5, ty: 14.8 },
    ],
    props: [
      { kind: 'campfire', tx: 8.5, ty: 11.4, animated: true, glow: true },
      { kind: 'crate', tx: 16.5, ty: 13.8 },
      { kind: 'bush', tx: 4.5, ty: 15.2 }, { kind: 'rock', tx: 14.0, ty: 15.6 },
    ],
    places, exits,
    home: { 'char:a_shao': ['loc:north_wall', 8.5, 9.0] },
    startAt: { tx: 12.5, ty: 8.5 },
    particles: ['rain'],
    factKey: 'north_out',
  })
}

function buildSouthWatergateCluster(locId, areaName, worldMap, names) {
  if (locId === 'loc:watergate_rooms') {
    const W = 14, H = 10
    const { tiles, solid } = makeIndoorBase(W, H, 'woodDark', 'inWallWood', [7])
    solid[3 * W + 4] = 1
    const doors = buildIndoorDoors(locId, '城南河沿', worldMap, names, W, H, tiles, solid, {
      'loc:south_watergate': { tx: 7.1, ty: 8.1, wall: 'south' },
      'loc:trader_camp': { tx: 11.8, ty: 5.5, wall: 'east' },
    })
    return finalizeMap({
      key: 'indoor:loc:watergate_rooms', area: '城南河沿', subLabel: '水门底下两间房', indoor: true, indoorLoc: locId,
      biome: 'city', region: 'south_tang', ambient: 'damp', W, H, tiles, solid,
      props: [
        { kind: 'kitchenStove', tx: 4.2, ty: 3.9 },
        { kind: 'firewoodPile', tx: 10.2, ty: 4.4 },
        { kind: 'bed', tx: 10.2, ty: 7.2 },
        { kind: 'candle', tx: 7.0, ty: 4.2, animated: true, glow: true },
      ],
      places: { [locId]: { tx: 7.0, ty: 6.0, r: 4.5, name: '水门底下两间房' } },
      doors,
      startAt: { tx: 7.1, ty: 7.0 },
      factKey: 'watergate_rooms',
    })
  }
  if (areaName === '城南河沿') {
    const W = 28, H = 20
    const { tiles, solid } = makeOutdoorBase(W, H, 'mud', 'wild')
    paintRect(tiles, solid, W, H, 2, 2, 25, 4, 'castleWall', true)
    // 水门流出的浅河沟
    for (let y = 5; y < H; y++) {
      tiles[y * W + 11] = 'water'; solid[y * W + 11] = 1
      tiles[y * W + 12] = 'shallow'; solid[y * W + 12] = 0
    }
    paintRect(tiles, solid, W, H, 10, 10, 14, 12, 'pier', false) // 过沟木板
    paintRect(tiles, solid, W, H, 4, 6, 8, 9, 'mud', true)
    const places = {
      'loc:south_watergate': { tx: 13.5, ty: 9.2, r: 3.4, name: '城南·水门' },
      'loc:trader_camp': { tx: 20.5, ty: 13.2, r: 3.6, name: '水门外的营' },
    }
    const doors = [{ to: 'loc:watergate_rooms', tx: 6.5, ty: 9.8, label: '进 · 水门底下两间房' }]
    const exits = buildExitsFromWays(new Set(['loc:south_watergate', 'loc:trader_camp', 'loc:watergate_rooms']), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'mud',
      anchors: { 'loc:market_east': [13.5, 6.2], 'loc:south_road': [17.0, 18.0] },
    })
    return finalizeMap({
      key: 'outdoor:城南河沿', area: '城南河沿', subLabel: '城南河沿', indoor: false,
      biome: 'river', region: 'south_tang', ambient: 'damp', W, H, tiles, solid,
      buildings: [
        { kind: 'watergateArch', tx: 12.0, ty: 6.2 },
        { kind: 'shanty', tx: 6.5, ty: 9.2, doorTo: 'loc:watergate_rooms' },
      ],
      props: [
        { kind: 'clothesline', tx: 6.5, ty: 12.5 },
        { kind: 'wagon', tx: 22.8, ty: 10.6 },
        { kind: 'campfire', tx: 19.2, ty: 12.2, animated: true, glow: true },
        { kind: 'wickerCage', tx: 23.2, ty: 14.5 },
        { kind: 'reeds', tx: 10.4, ty: 14.2 }, { kind: 'reeds', tx: 10.6, ty: 16.4 },
      ],
      places, doors, exits,
      home: {
        'char:gu_san': ['loc:trader_camp', 19.6, 13.8],
        'item:cages': ['loc:trader_camp', 22.2, 13.6],
      },
      startAt: { tx: 14.0, ty: 10.8 },
      particles: ['rain'],
      factKey: 'south_watergate',
    })
  }
  if (locId === 'loc:south_road') {
    const W = 24, H = 17
    const { tiles, solid } = makeOutdoorBase(W, H, 'wild', 'wild')
    paintLine(tiles, W, H, 12, 2, 12, 15, 'mud', 1.5)
    const places = { [locId]: { tx: 12.0, ty: 9.0, r: 4.0, name: '城南·水门外的路' } }
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'mud',
      anchors: { 'loc:south_watergate': [12.0, 2.8], 'loc:south_tang': [12.0, 14.8] },
    })
    return finalizeMap({
      key: 'outdoor:城南·水门外', area: '城南·水门外', subLabel: '水门外的路', indoor: false,
      biome: 'road', region: 'south_tang', ambient: 'damp', W, H, tiles, solid,
      props: [
        { kind: 'willow', tx: 6.2, ty: 6.4 }, { kind: 'willow', tx: 17.8, ty: 11.4 },
        { kind: 'reeds', tx: 8.6, ty: 12.4 }, { kind: 'bush', tx: 15.8, ty: 6.5 },
        { kind: 'signpost', tx: 13.8, ty: 3.8 }, { kind: 'signpost', tx: 13.8, ty: 13.6 },
      ],
      places, exits,
      startAt: { tx: 12.0, ty: 9.0 },
      particles: ['rain'],
      factKey: 'south_road',
    })
  }
  if (locId === 'loc:south_tang') {
    const W = 26, H = 19
    const { tiles, solid } = makeOutdoorBase(W, H, 'grass', 'wild')
    paintRect(tiles, solid, W, H, 13, 9, 22, 15, 'mud', false) // 牲口栏
    paintRect(tiles, solid, W, H, 5, 3, 10, 7, 'grass', true)
    const places = { [locId]: { tx: 12.0, ty: 11.5, r: 4.0, name: '南塘·栏屋' } }
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'mud',
      anchors: { 'loc:south_road': [12.0, 2.8], 'loc:mud_flat': [12.0, 16.8] },
    })
    return finalizeMap({
      key: 'outdoor:南塘', area: '南塘', subLabel: '南塘·栏屋', indoor: false,
      biome: 'marsh', region: 'south_tang', ambient: 'damp', W, H, tiles, solid,
      buildings: [{ kind: 'barnHut', tx: 7.5, ty: 7.6 }],
      props: [
        { kind: 'well', tx: 12.0, ty: 8.6 },
        { kind: 'livestockPen', tx: 18.0, ty: 9.4 },
        { kind: 'livestockPen', tx: 18.0, ty: 15.0 },
        { kind: 'pigProp', tx: 16.2, ty: 11.2 }, { kind: 'pigProp', tx: 18.6, ty: 12.4 },
        { kind: 'sheepProp', tx: 20.2, ty: 11.0 }, { kind: 'sheepProp', tx: 19.6, ty: 13.6 },
        { kind: 'lantern', tx: 10.2, ty: 8.2, glow: true },
        { kind: 'willow', tx: 4.5, ty: 14.0 },
      ],
      places, exits,
      home: {
        'char:lu_wu': ['loc:south_tang', 10.6, 11.2],
        'item:yard_pitchfork': ['loc:south_tang', 13.4, 10.8],
      },
      startAt: { tx: 12.0, ty: 13.0 },
      particles: ['rain', 'mist'],
      factKey: 'south_tang',
    })
  }
  // 南塘·烂泥滩
  const W = 24, H = 18
  const { tiles, solid } = makeOutdoorBase(W, H, 'marsh', 'marshWater')
  paintRect(tiles, solid, W, H, 5, 6, 18, 13, 'mud', false)
  paintRect(tiles, solid, W, H, 11, 2, 13, 12, 'boardwalk', false)
  const places = { [locId]: { tx: 12.0, ty: 10.5, r: 4.0, name: '南塘·烂泥滩' } }
  const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
    W, H, tiles, solid, places, pathTile: 'boardwalk',
    anchors: { 'loc:south_tang': [12.0, 2.8] },
  })
  return finalizeMap({
    key: 'outdoor:南塘·烂泥滩', area: '南塘·烂泥滩', subLabel: '南塘·烂泥滩', indoor: false,
    biome: 'marsh', region: 'south_tang', ambient: 'mist', W, H, tiles, solid,
    props: [
      { kind: 'reeds', tx: 6.5, ty: 7.2 }, { kind: 'reeds', tx: 8.2, ty: 12.2 },
      { kind: 'reeds', tx: 16.5, ty: 8.4 }, { kind: 'reeds', tx: 17.6, ty: 13.2 },
      { kind: 'lilyPad', tx: 5.5, ty: 14.5 }, { kind: 'fogWisp', tx: 14.5, ty: 11.5 },
      { kind: 'willow', tx: 5.0, ty: 6.2 },
    ],
    places, exits,
    startAt: { tx: 12.0, ty: 7.5 },
    particles: ['rain', 'mist'],
    factKey: 'mud_flat',
  })
}

// ============================================================================
// 四、河东、雨神庙、沿河与静湖（结局月夜平石圣地！）
// ============================================================================
function buildEastRiverLake(locId, areaName, worldMap, names, facts) {
  if (locId === 'loc:east_landing') {
    const W = 26, H = 20
    const { tiles, solid } = makeOutdoorBase(W, H, 'grass', 'wild')
    for (let y = 0; y < H; y++) {
      const rx = Math.round(5 + Math.sin(y * 0.28) * 1.0)
      for (let x = 0; x <= rx; x++) { tiles[y * W + x] = 'water'; solid[y * W + x] = 1 }
      tiles[y * W + (rx + 1)] = 'sand'
    }
    paintRect(tiles, solid, W, H, 4, 9, 8, 11, 'pier', false)
    const places = { [locId]: { tx: 11.5, ty: 10.5, r: 4.0, name: '对岸渡口' } }
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'road',
      anchors: {
        'loc:liudu_ferry': [5.2, 10.2],
        'loc:road_north': [12.0, 2.8],
        'loc:rain_shrine': [19.5, 3.2],
        'loc:lake_north': [23.4, 10.5],
        'loc:riverbank_reeds': [12.0, 17.6],
      },
    })
    return finalizeMap({
      key: 'outdoor:河东', area: '河东', subLabel: '河东·对岸渡口', indoor: false,
      biome: 'river', region: 'river', ambient: 'cool', W, H, tiles, solid,
      props: [
        { kind: 'lantern', tx: 8.4, ty: 8.6, glow: true },
        { kind: 'willow', tx: 8.5, ty: 6.4 }, { kind: 'willow', tx: 9.2, ty: 14.6 },
        { kind: 'reeds', tx: 7.0, ty: 13.5 }, { kind: 'reeds', tx: 7.4, ty: 7.2 },
        { kind: 'rock', tx: 15.2, ty: 12.6 },
      ],
      places, exits,
      home: {
        'item:reed_smoke': ['loc:east_landing', 13.4, 12.4],
        'char:smoke_keeper': ['loc:east_landing', 14.8, 12.2],
      },
      startAt: { tx: 9.8, ty: 10.5 },
      particles: ['rain'],
      factKey: 'east_landing',
    })
  }
  if (locId === 'loc:rain_shrine') {
    const W = 16, H = 13
    const { tiles, solid } = makeIndoorBase(W, H, 'mossStone', 'inWallStone', [8])
    // 塌掉的屋顶正下方留出一汪有涟漪的活水洼！
    paintRect(tiles, solid, W, H, 10, 5, 11, 6, 'shallow', false)
    for (let x = 6; x <= 9; x++) solid[3 * W + x] = 1
    const lampOut = facts.has('shrine_lamp_out')
    const doors = buildIndoorDoors(locId, '河东·雨神庙', worldMap, names, W, H, tiles, solid, {
      'loc:east_landing': { tx: 8.1, ty: 11.1, wall: 'south' },
    })
    return finalizeMap({
      key: 'indoor:loc:rain_shrine', area: '河东·雨神庙', subLabel: '雨神庙', indoor: true, indoorLoc: locId,
      biome: 'shrine', region: 'river', ambient: lampOut ? 'dim' : 'damp', W, H, tiles, solid,
      props: [
        { kind: 'altar', tx: 8.0, ty: 4.0 },
        { kind: 'ruinedPillar', tx: 4.0, ty: 5.5 },
        { kind: 'ruinedPillar', tx: 12.5, ty: 5.5 },
        ...(lampOut ? [] : [{ kind: 'clayLamp', tx: 6.4, ty: 6.2, animated: true, glow: true }]),
      ],
      windows: [{ tx: 11.0, ty: 3.5, w: 30, tint: 'rgba(166,198,224,0.14)' }],
      places: { [locId]: { tx: 8.0, ty: 7.5, r: 5.0, name: '雨神庙' } },
      doors,
      home: {
        'char:shrine_keeper': ['loc:rain_shrine', 6.4, 9.2],
        'item:shrine_lamp': ['loc:rain_shrine', 6.4, 6.2],
        'item:shrine_slab': ['loc:rain_shrine', 4.2, 8.0],
        'item:shrine_trough': ['loc:rain_shrine', 11.8, 8.6],
      },
      startAt: { tx: 8.1, ty: 9.6 },
      particles: ['drip'],
      factKey: `rs${lampOut ? 1 : 0}`,
    })
  }
  if (locId === 'loc:lake_hut') {
    const W = 13, H = 10
    const { tiles, solid } = makeIndoorBase(W, H, 'woodDark', 'inWallWood', [6])
    solid[4 * W + 3] = 1; solid[4 * W + 9] = 1
    const doors = buildIndoorDoors(locId, '静湖', worldMap, names, W, H, tiles, solid, {
      'loc:lake_north': { tx: 6.1, ty: 8.1, wall: 'south' },
      'loc:lake_stones': { tx: 10.8, ty: 5.5, wall: 'east' },
    })
    return finalizeMap({
      key: 'indoor:loc:lake_hut', area: '静湖', subLabel: '守湖人小屋', indoor: true, indoorLoc: locId,
      biome: 'lake', region: 'lake', ambient: 'dim', W, H, tiles, solid,
      props: [
        { kind: 'bed', tx: 3.4, ty: 5.0 },
        { kind: 'archedWindow', tx: 9.2, ty: 2.8 },
        { kind: 'tavernTable', tx: 9.2, ty: 4.8 },
        { kind: 'crate', tx: 3.2, ty: 7.2 },
        { kind: 'bookshelf', tx: 6.2, ty: 3.3 },
      ],
      places: { [locId]: { tx: 6.5, ty: 6.0, r: 4.5, name: '静湖·守湖人小屋' } },
      doors,
      home: {
        'char:laoya': ['loc:lake_hut', 6.5, 5.2],
        'item:ring': ['loc:lake_hut', 9.2, 5.6],
      },
      startAt: { tx: 6.1, ty: 7.0 },
      factKey: 'lake_hut',
    })
  }
  if (areaName === '静湖') {
    const W = 32, H = 24
    const { tiles, solid } = makeOutdoorBase(W, H, 'grass', 'wild')
    // 大片如铁般平静的湖水占东南方
    for (let y = 8; y < H; y++) {
      for (let x = 14; x < W; x++) {
        const d = Math.hypot((x - 24) * 0.85, (y - 16) * 1.05)
        if (d < 10.5) { tiles[y * W + x] = 'water'; solid[y * W + x] = 1 }
        else if (d < 12.2) { tiles[y * W + x] = 'sand'; solid[y * W + x] = 0 }
      }
    }
    // 伸入湖心的月夜平石半岛（loc:lake_flat）及浅滩石径
    paintRect(tiles, solid, W, H, 13, 15, 19, 17, 'sand', false)
    paintRect(tiles, solid, W, H, 18, 15, 22, 18, 'mossStone', false)
    paintRect(tiles, solid, W, H, 7, 3, 11, 6, 'grass', true)

    const moon = facts.has('moon_rise')
    const places = {
      'loc:lake_north': { tx: 10.5, ty: 9.5, r: 3.4, name: '静湖·北岸' },
      'loc:lake_stones': { tx: 13.0, ty: 15.8, r: 3.2, name: '静湖·石滩' },
      'loc:lake_flat': { tx: 20.0, ty: 16.5, r: 3.0, name: '静湖·平石' },
    }
    const doors = [{ to: 'loc:lake_hut', tx: 9.2, ty: 7.1, label: '进 · 守湖人小屋' }]
    const exits = buildExitsFromWays(new Set(['loc:lake_north', 'loc:lake_stones', 'loc:lake_flat', 'loc:lake_hut']), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'road',
      anchors: { 'loc:east_landing': [2.6, 9.5] },
    })
    return finalizeMap({
      key: 'outdoor:静湖', area: '静湖', subLabel: '静湖', indoor: false,
      biome: 'lake', region: 'lake', ambient: moon ? 'eerie' : 'cool', W, H, tiles, solid,
      buildings: [{ kind: 'lakeHut', tx: 9.2, ty: 6.7, doorTo: 'loc:lake_hut' }],
      props: [
        { kind: 'kneelStone', tx: 20.5, ty: 16.5 },
        { kind: 'willow', tx: 5.5, ty: 6.8 }, { kind: 'willow', tx: 16.5, ty: 6.8 },
        { kind: 'pine', tx: 4.8, ty: 16.2 }, { kind: 'pine', tx: 6.6, ty: 19.4 },
        { kind: 'reeds', tx: 15.8, ty: 12.6 }, { kind: 'reeds', tx: 14.5, ty: 19.6 },
        { kind: 'lilyPad', tx: 25.0, ty: 14.2 }, { kind: 'fogWisp', tx: 23.0, ty: 18.0 },
      ],
      lights: moon ? [{ tx: 20.5, ty: 16.5, kind: 'moonShaft', radius: 64, color: '#b6d8ff', flicker: false }] : [],
      places, doors, exits,
      home: {
        'item:lake_shore_stones': ['loc:lake_north', 13.5, 9.8],
        'char:girl': ['loc:lake_stones', 14.2, 15.6],
        'item:hairband': ['loc:lake_stones', 12.2, 17.0],
      },
      startAt: { tx: 9.0, ty: 10.0 },
      particles: moon ? ['mist', 'fireflies'] : ['rain', 'mist'],
      factKey: `lake${moon ? 1 : 0}`,
    })
  }
  // 沿河 4 段（芦苇 / 小径 / 旧营 / 南头鱼梁）
  const W = 24, H = 19
  const { tiles, solid } = makeOutdoorBase(W, H, 'grass', 'wild')
  for (let y = 0; y < H; y++) {
    const rx = Math.round(5 + Math.sin(y * 0.3) * 0.9)
    for (let x = 0; x <= rx; x++) { tiles[y * W + x] = 'water'; solid[y * W + x] = 1 }
    tiles[y * W + (rx + 1)] = 'sand'
  }
  paintLine(tiles, W, H, 12, 2, 12, 17, 'road', 1.2)
  const places = { [locId]: { tx: 12.0, ty: 9.8, r: 4.0, name: placeNameOf(worldMap, names, locId) } }
  const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
    W, H, tiles, solid, places, pathTile: 'road',
    anchors: {
      'loc:east_landing': [12.0, 2.8],
      'loc:riverbank_reeds': [12.0, 2.8],
      'loc:riverbank_path': locId === 'loc:riverbank_reeds' ? [12.0, 16.8] : [12.0, 2.8],
      'loc:riverbank_camp': locId === 'loc:riverbank_path' ? [12.0, 16.8] : [12.0, 2.8],
      'loc:riverbank_south': [12.0, 16.8],
    },
  })
  const props = [
    { kind: 'reeds', tx: 7.2, ty: 5.5 }, { kind: 'reeds', tx: 7.5, ty: 13.5 },
    { kind: 'willow', tx: 17.6, ty: 6.4 }, { kind: 'bush', tx: 16.8, ty: 13.8 },
  ]
  const home = {}
  if (locId === 'loc:riverbank_reeds') {
    props.push({ kind: 'reeds', tx: 9.2, ty: 8.2 }, { kind: 'reeds', tx: 14.6, ty: 9.2 }, { kind: 'reeds', tx: 9.6, ty: 11.4 })
  } else if (locId === 'loc:riverbank_path') {
    home['char:tow_five'] = [locId, 11.2, 9.6]
    home['item:tow_post'] = [locId, 8.6, 10.6]
  } else if (locId === 'loc:riverbank_camp') {
    props.push({ kind: 'campfire', tx: 14.8, ty: 9.8, animated: true, glow: true })
    home['char:lao_geng'] = [locId, 13.4, 9.8]
  } else if (locId === 'loc:riverbank_south') {
    home['item:weir'] = [locId, 7.8, 10.2]
    home['char:lao_geng_after'] = [locId, 10.4, 11.2]
  }
  return finalizeMap({
    key: `outdoor:${areaName}`, area: areaName, subLabel: areaName, indoor: false,
    biome: 'river', region: 'river', ambient: 'cool', W, H, tiles, solid, props, places, exits, home,
    startAt: { tx: 12.0, ty: 9.8 },
    particles: ['rain'],
    factKey: locId,
  })
}

// ============================================================================
// 五、官道车阵、石桥巨魔、旧驿亭、荒丘地洞、黑松林狼窝
// ============================================================================
function buildRoadAndWilds(locId, areaName, worldMap, names) {
  if (areaName === '官道') {
    const W = 28, H = 22
    const { tiles, solid } = makeOutdoorBase(W, H, 'grass', 'wild')
    paintLine(tiles, W, H, 14, 2, 14, 20, 'mud', 1.8)
    paintLine(tiles, W, H, 2, 15, 26, 15, 'road', 1.2)
    const places = {
      'loc:caravan_camp': { tx: 14.0, ty: 7.5, r: 3.8, name: '坡下车阵' },
      'loc:road_north': { tx: 14.0, ty: 15.2, r: 3.8, name: '官道·柳渡北段' },
    }
    const exits = buildExitsFromWays(new Set(['loc:caravan_camp', 'loc:road_north']), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'road',
      anchors: {
        'loc:stone_bridge': [14.0, 2.8],
        'loc:east_landing': [14.0, 19.6],
        'loc:barrow': [2.6, 15.2],
        'loc:pine_camp': [25.4, 15.2],
      },
    })
    return finalizeMap({
      key: 'outdoor:官道', area: '官道', subLabel: '官道与坡下车阵', indoor: false,
      biome: 'road', region: 'road', ambient: 'cool', W, H, tiles, solid,
      props: [
        { kind: 'wagon', tx: 9.6, ty: 6.8 },
        { kind: 'wagon', tx: 18.4, ty: 6.4 },
        { kind: 'wagon', tx: 9.6, ty: 10.0 },
        { kind: 'wagon', tx: 18.6, ty: 10.0 },
        { kind: 'campfire', tx: 11.4, ty: 8.6, animated: true, glow: true },
        { kind: 'tree', tx: 5.5, ty: 11.5 }, { kind: 'pine', tx: 22.8, ty: 11.2 },
        { kind: 'tree', tx: 6.4, ty: 18.2 }, { kind: 'rock', tx: 20.5, ty: 17.8 },
      ],
      places, exits,
      home: {
        'char:barto': ['loc:caravan_camp', 13.8, 8.2],
        'char:loko': ['loc:road_north', 11.5, 14.4],
      },
      startAt: { tx: 14.0, ty: 16.0 },
      particles: ['rain'],
      factKey: 'road_north',
    })
  }
  if (locId === 'loc:stone_bridge') {
    const W = 26, H = 20
    const { tiles, solid } = makeOutdoorBase(W, H, 'grass', 'wild')
    // 东西横穿整图的灰水河道 + 中央宽石桥
    for (let x = 0; x < W; x++) {
      for (let y = 7; y <= 12; y++) { tiles[y * W + x] = 'water'; solid[y * W + x] = 1 }
    }
    paintRect(tiles, solid, W, H, 10, 6, 15, 13, 'bridgeStone', false)
    paintLine(tiles, W, H, 13, 2, 13, 6, 'road', 1.4)
    paintLine(tiles, W, H, 13, 13, 13, 18, 'road', 1.4)
    paintLine(tiles, W, H, 2, 15, 12, 15, 'road', 1.1)
    const places = { [locId]: { tx: 13.0, ty: 10.2, r: 4.0, name: '石桥' } }
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'road',
      anchors: { 'loc:silver_gate': [13.0, 2.8], 'loc:caravan_camp': [13.0, 17.6], 'loc:post_halt': [2.6, 15.2] },
    })
    return finalizeMap({
      key: 'outdoor:石桥', area: '石桥', subLabel: '石桥', indoor: false,
      biome: 'river', region: 'road', ambient: 'cool', W, H, tiles, solid,
      props: [
        { kind: 'lantern', tx: 9.8, ty: 6.6, glow: true },
        { kind: 'lantern', tx: 16.2, ty: 13.4, glow: true },
        { kind: 'willow', tx: 5.2, ty: 5.5 }, { kind: 'willow', tx: 20.6, ty: 15.5 },
        { kind: 'reeds', tx: 7.4, ty: 13.6 }, { kind: 'reeds', tx: 18.4, ty: 6.4 },
      ],
      places, exits,
      home: {
        'char:troll': ['loc:stone_bridge', 13.0, 9.6],
        'char:relay_boy': ['loc:stone_bridge', 10.8, 14.6],
      },
      startAt: { tx: 13.0, ty: 15.5 },
      particles: ['rain'],
      factKey: 'stone_bridge',
    })
  }
  if (locId === 'loc:post_halt') {
    const W = 24, H = 18
    const { tiles, solid } = makeOutdoorBase(W, H, 'grass', 'wild')
    paintLine(tiles, W, H, 12, 2, 12, 15, 'mud', 1.3)
    paintLine(tiles, W, H, 12, 10, 22, 10, 'road', 1.2)
    paintRect(tiles, solid, W, H, 8, 4, 14, 7, 'mossStone', true)
    const places = { [locId]: { tx: 12.0, ty: 10.2, r: 4.0, name: '官道·旧驿亭' } }
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'road',
      anchors: { 'loc:silver_gate': [12.0, 2.8], 'loc:stone_bridge': [21.6, 10.2] },
    })
    return finalizeMap({
      key: 'outdoor:官道·驿亭', area: '官道·驿亭', subLabel: '官道·旧驿亭', indoor: false,
      biome: 'ruins', region: 'road', ambient: 'dim', W, H, tiles, solid,
      buildings: [{ kind: 'postPavilion', tx: 11.2, ty: 7.5 }],
      props: [
        { kind: 'ruinedPillar', tx: 6.5, ty: 9.2 },
        { kind: 'lantern', tx: 14.8, ty: 8.0, glow: true },
        { kind: 'tree', tx: 5.0, ty: 14.0 }, { kind: 'pine', tx: 18.6, ty: 5.6 },
      ],
      places, exits,
      home: {
        'char:courier': ['loc:post_halt', 11.2, 9.2],
        'item:horse_trough': ['loc:post_halt', 14.5, 9.8],
        'item:relay_book': ['loc:post_halt', 9.6, 10.2],
        'item:relay_token': ['loc:post_halt', 12.8, 11.2],
        'item:left_shoes': ['loc:post_halt', 15.6, 11.0],
        'item:old_shoes_left': ['loc:post_halt', 16.4, 10.4],
      },
      startAt: { tx: 12.0, ty: 12.8 },
      particles: ['rain'],
      factKey: 'post_halt',
    })
  }
  if (locId === 'loc:barrow') {
    const W = 26, H = 20
    const { tiles, solid } = makeOutdoorBase(W, H, 'wild', 'wild')
    paintRect(tiles, solid, W, H, 9, 8, 17, 13, 'mossStone', false)
    paintRect(tiles, solid, W, H, 10, 5, 12, 6, 'stairStone', false) // 向下地洞口
    const places = { [locId]: { tx: 13.0, ty: 11.2, r: 4.2, name: '荒丘·乱葬' } }
    const doors = [{ to: 'loc:barrow_pit', tx: 11.0, ty: 6.0, label: '钻下 · 荒丘地洞' }]
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'mud', skipLocs: new Set(['loc:barrow_pit']),
      anchors: { 'loc:road_north': [23.4, 11.2] },
    })
    return finalizeMap({
      key: 'outdoor:荒丘', area: '荒丘', subLabel: '荒丘·乱葬', indoor: false,
      biome: 'ruins', region: 'forest', ambient: 'eerie', W, H, tiles, solid,
      props: [
        { kind: 'deadTree', tx: 6.2, ty: 7.4 },
        { kind: 'graveMound', tx: 7.4, ty: 12.6 }, { kind: 'graveMound', tx: 17.5, ty: 7.8 },
        { kind: 'graveMound', tx: 18.8, ty: 13.8 }, { kind: 'graveMound', tx: 8.6, ty: 15.8 },
        { kind: 'tombSlab', tx: 15.0, ty: 7.4 },
        { kind: 'fogWisp', tx: 10.2, ty: 13.6 }, { kind: 'fogWisp', tx: 16.4, ty: 11.5 },
      ],
      places, doors, exits,
      home: {
        'char:ghost': ['loc:barrow', 14.5, 9.6],
        'char:hake': ['loc:barrow', 10.6, 12.4],
        'item:count_stone': ['loc:barrow', 12.2, 13.4],
        'item:grave': ['loc:barrow', 16.4, 12.2],
        'item:barrow_whistle': ['loc:barrow', 15.2, 14.0],
      },
      startAt: { tx: 19.0, ty: 11.2 },
      particles: ['rain', 'mist'],
      factKey: 'barrow',
    })
  }
  if (locId === 'loc:barrow_pit' || locId === 'loc:barrow_deep') {
    const isDeep = locId === 'loc:barrow_deep'
    const W = 15, H = 12
    const { tiles, solid } = makeIndoorBase(W, H, 'cave', 'inWallCave', [7])
    if (!isDeep) paintRect(tiles, solid, W, H, 6, 5, 8, 6, 'shallow', false)
    const doors = buildIndoorDoors(locId, '荒丘地洞', worldMap, names, W, H, tiles, solid, isDeep
      ? { 'loc:barrow_pit': { tx: 7.1, ty: 10.1, wall: 'south' } }
      : { 'loc:barrow': { tx: 7.1, ty: 10.1, wall: 'south' }, 'loc:barrow_deep': { tx: 7.1, ty: 3.1, wall: 'north' } })
    return finalizeMap({
      key: `indoor:${locId}`, area: '荒丘地洞', subLabel: isDeep ? '地洞·深处' : '荒丘·地洞', indoor: true, indoorLoc: locId,
      biome: 'cave', region: 'forest', ambient: 'eerie', W, H, tiles, solid,
      props: [
        { kind: 'rock', tx: 3.8, ty: 4.8 }, { kind: 'rock', tx: 11.2, ty: 5.2 },
        { kind: 'rock', tx: 4.2, ty: 8.0 },
        ...(isDeep ? [{ kind: 'tombSlab', tx: 7.5, ty: 4.0 }] : [{ kind: 'lantern', tx: 5.0, ty: 5.0, glow: true }]),
      ],
      windows: isDeep ? [] : [{ tx: 7.5, ty: 3.4, w: 22, tint: 'rgba(164,194,220,0.14)' }],
      places: { [locId]: { tx: 7.5, ty: 7.0, r: 4.6, name: isDeep ? '地洞·深处' : '荒丘·地洞' } },
      doors,
      home: isDeep ? { 'item:slab': ['loc:barrow_deep', 7.5, 4.8] } : { 'item:blanket': ['loc:barrow_pit', 10.2, 7.6] },
      startAt: { tx: 7.2, ty: 8.6 },
      particles: ['drip'],
      factKey: locId,
    })
  }
  if (locId === 'loc:wolf_den') {
    const W = 15, H = 11
    const { tiles, solid } = makeIndoorBase(W, H, 'road', 'inWallCave', [7])
    const doors = buildIndoorDoors(locId, '黑松林·狼窝', worldMap, names, W, H, tiles, solid, {
      'loc:pine_camp': { tx: 7.1, ty: 9.1, wall: 'south' },
    })
    return finalizeMap({
      key: 'indoor:loc:wolf_den', area: '黑松林·狼窝', subLabel: '黑松林·狼窝', indoor: true, indoorLoc: locId,
      biome: 'cave', region: 'forest', ambient: 'dim', W, H, tiles, solid,
      props: [
        { kind: 'rock', tx: 3.6, ty: 4.4 }, { kind: 'rock', tx: 11.4, ty: 4.6 },
        { kind: 'firewoodPile', tx: 10.8, ty: 7.2 },
      ],
      places: { [locId]: { tx: 7.5, ty: 6.2, r: 4.6, name: '黑松林·狼窝' } },
      doors,
      home: { 'char:wolf_pack': ['loc:wolf_den', 7.5, 5.2] },
      startAt: { tx: 7.2, ty: 7.8 },
      particles: ['dust'],
      factKey: 'wolf_den',
    })
  }
  // 黑松林（林口营地 + 松林洼地 + 黑松林深处）
  const W = 32, H = 22
  const { tiles, solid } = makeOutdoorBase(W, H, 'forest', 'wild')
  paintLine(tiles, W, H, 2, 11, 27, 11, 'road', 1.1)
  paintLine(tiles, W, H, 15, 11, 15, 17, 'road', 1.0)
  const places = {
    'loc:pine_camp': { tx: 8.5, ty: 11.2, r: 3.5, name: '林口营地' },
    'loc:pine_hollow': { tx: 16.5, ty: 15.8, r: 3.4, name: '松林·洼地' },
    'loc:pine_deep': { tx: 25.5, ty: 11.2, r: 3.4, name: '黑松林·深处' },
  }
  const exits = buildExitsFromWays(new Set(['loc:pine_camp', 'loc:pine_hollow', 'loc:pine_deep']), worldMap, names, {
    W, H, tiles, solid, places, pathTile: 'road',
    anchors: { 'loc:road_north': [2.6, 11.2], 'loc:wolf_den': [10.5, 3.6] },
  })
  const props = [
    { kind: 'campfire', tx: 9.8, ty: 9.8, animated: true, glow: true },
    { kind: 'campfire', tx: 17.8, ty: 14.8, animated: true, glow: true },
    { kind: 'tarpWood', tx: 6.6, ty: 8.6 },
    { kind: 'pine', tx: 5.0, ty: 5.5 }, { kind: 'pine', tx: 14.2, ty: 5.8 }, { kind: 'pine', tx: 20.5, ty: 5.5 },
    { kind: 'pine', tx: 26.5, ty: 5.8 }, { kind: 'pine', tx: 22.8, ty: 16.2 }, { kind: 'pine', tx: 6.2, ty: 16.8 },
    { kind: 'pine', tx: 28.4, ty: 15.0 }, { kind: 'rock', tx: 12.2, ty: 16.4 }, { kind: 'bush', tx: 20.5, ty: 9.0 },
  ]
  return finalizeMap({
    key: 'outdoor:黑松林', area: '黑松林', subLabel: '黑松林', indoor: false,
    biome: 'forest', region: 'forest', ambient: 'dim', W, H, tiles, solid,
    props,
    lights: [{ tx: 28.8, ty: 11.0, kind: 'moonShaft', radius: 46, color: '#e6f0ff', flicker: false }],
    places, exits,
    home: {
      'char:tun': ['loc:pine_camp', 8.0, 10.6],
      'char:wo': ['loc:pine_hollow', 16.2, 15.2],
    },
    startAt: { tx: 7.0, ty: 11.2 },
    particles: ['rain', 'leaves'],
    factKey: 'pine_forest',
  })
}

// ============================================================================
// 六、南边沼泽群（边缘/深处、巫婆屋室外/室内、沉船、枯树、浮岛）
// ============================================================================
function buildMarshCluster(locId, areaName, worldMap, names) {
  if (locId === 'loc:witch_hut_in') {
    const W = 14, H = 11
    const { tiles, solid } = makeIndoorBase(W, H, 'woodDark', 'inWallWood', [7])
    solid[4 * W + 4] = 1; solid[4 * W + 10] = 1
    const doors = buildIndoorDoors(locId, '沼泽·巫婆屋·屋里', worldMap, names, W, H, tiles, solid, {
      'loc:witch_hut': { tx: 7.1, ty: 9.1, wall: 'south' },
    })
    return finalizeMap({
      key: 'indoor:loc:witch_hut_in', area: '沼泽·巫婆屋·屋里', subLabel: '巫婆屋里', indoor: true, indoorLoc: locId,
      biome: 'marsh', region: 'marsh', ambient: 'eerie', W, H, tiles, solid,
      props: [
        { kind: 'cauldron', tx: 4.5, ty: 5.2, animated: true, glow: true },
        { kind: 'archiveRack', tx: 7.5, ty: 3.6 },
        { kind: 'archiveRack', tx: 10.8, ty: 3.6 },
        { kind: 'candle', tx: 9.6, ty: 6.4, animated: true, glow: true },
        { kind: 'tavernTable', tx: 10.2, ty: 7.2 },
        { kind: 'clayJar', tx: 3.4, ty: 7.8 },
      ],
      places: { [locId]: { tx: 7.2, ty: 6.8, r: 4.5, name: '巫婆屋里' } },
      doors,
      startAt: { tx: 7.1, ty: 8.0 },
      particles: ['greenMist'],
      factKey: 'witch_hut_in',
    })
  }
  if (locId === 'loc:witch_hut') {
    const W = 24, H = 18
    const { tiles, solid } = makeOutdoorBase(W, H, 'marsh', 'marshWater')
    paintRect(tiles, solid, W, H, 9, 4, 14, 8, 'marsh', true)
    paintLine(tiles, W, H, 12, 9, 12, 16, 'boardwalk', 1.1)
    const places = { [locId]: { tx: 12.0, ty: 11.2, r: 3.8, name: '巫婆屋' } }
    const doors = [{ to: 'loc:witch_hut_in', tx: 12.0, ty: 8.9, label: '掀帘 · 进巫婆屋里' }]
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'boardwalk', skipLocs: new Set(['loc:witch_hut_in']),
      anchors: { 'loc:marsh_edge': [12.0, 15.8] },
    })
    return finalizeMap({
      key: 'outdoor:沼泽·巫婆屋', area: '沼泽·巫婆屋', subLabel: '沼泽·巫婆屋', indoor: false,
      biome: 'marsh', region: 'marsh', ambient: 'eerie', W, H, tiles, solid,
      buildings: [{ kind: 'witchHut', tx: 12.0, ty: 8.6, doorTo: 'loc:witch_hut_in' }],
      props: [
        { kind: 'cauldron', tx: 8.4, ty: 9.8, animated: true, glow: true },
        { kind: 'deadTree', tx: 5.4, ty: 7.4 }, { kind: 'willow', tx: 18.6, ty: 8.0 },
        { kind: 'reeds', tx: 6.4, ty: 13.6 }, { kind: 'reeds', tx: 17.2, ty: 13.8 },
        { kind: 'fogWisp', tx: 15.5, ty: 11.6 },
      ],
      places, doors, exits,
      home: {
        'char:morga': ['loc:witch_hut', 13.8, 10.2],
        'item:morga_bones': ['loc:witch_hut', 10.4, 9.8],
      },
      startAt: { tx: 12.0, ty: 13.4 },
      particles: ['rain', 'mist', 'greenMist'],
      factKey: 'witch_hut',
    })
  }
  if (locId === 'loc:wreck') {
    const W = 24, H = 18
    const { tiles, solid } = makeOutdoorBase(W, H, 'marshWater', 'marshWater')
    paintRect(tiles, solid, W, H, 6, 6, 17, 13, 'marsh', false)
    paintLine(tiles, W, H, 12, 13, 12, 16, 'boardwalk', 1.1)
    const places = { [locId]: { tx: 12.0, ty: 11.4, r: 3.8, name: '沼泽·沉船' } }
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'boardwalk',
      anchors: { 'loc:marsh_edge': [12.0, 15.8] },
    })
    return finalizeMap({
      key: 'outdoor:沼泽·沉船', area: '沼泽·沉船', subLabel: '沼泽·沉船', indoor: false,
      biome: 'marsh', region: 'marsh', ambient: 'mist', W, H, tiles, solid,
      props: [
        { kind: 'sunkenShip', tx: 12.0, ty: 9.0 },
        { kind: 'lantern', tx: 13.6, ty: 8.4, glow: true },
        { kind: 'reeds', tx: 6.8, ty: 11.2 }, { kind: 'reeds', tx: 16.8, ty: 10.8 },
        { kind: 'lilyPad', tx: 5.0, ty: 6.0 }, { kind: 'fogWisp', tx: 15.2, ty: 12.4 },
      ],
      places, exits,
      home: { 'item:wreck_hold': ['loc:wreck', 12.4, 10.4] },
      startAt: { tx: 12.0, ty: 13.6 },
      particles: ['rain', 'mist', 'fireflies'],
      factKey: 'wreck',
    })
  }
  if (locId === 'loc:marsh_tree') {
    const W = 24, H = 18
    const { tiles, solid } = makeOutdoorBase(W, H, 'marsh', 'marshWater')
    paintLine(tiles, W, H, 12, 10, 12, 16, 'boardwalk', 1.1)
    const places = { [locId]: { tx: 12.0, ty: 11.0, r: 3.8, name: '沼泽·枯树' } }
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'boardwalk',
      anchors: { 'loc:marsh_edge': [12.0, 15.8] },
    })
    return finalizeMap({
      key: 'outdoor:沼泽枯树', area: '沼泽枯树', subLabel: '沼泽·枯树', indoor: false,
      biome: 'marsh', region: 'marsh', ambient: 'mist', W, H, tiles, solid,
      props: [
        { kind: 'deadTree', tx: 12.0, ty: 8.8 },
        { kind: 'reeds', tx: 6.2, ty: 9.2 }, { kind: 'reeds', tx: 17.4, ty: 10.6 },
        { kind: 'fogWisp', tx: 8.5, ty: 11.5 }, { kind: 'fogWisp', tx: 15.8, ty: 7.4 },
      ],
      places, exits,
      home: { 'char:lost': ['loc:marsh_tree', 12.8, 10.2] },
      startAt: { tx: 12.0, ty: 13.6 },
      particles: ['rain', 'mist', 'fireflies'],
      factKey: 'marsh_tree',
    })
  }
  if (locId === 'loc:marsh_float') {
    const W = 24, H = 18
    const { tiles, solid } = makeOutdoorBase(W, H, 'marshWater', 'marshWater')
    for (let y = 5; y <= 13; y++) {
      for (let x = 7; x <= 16; x++) {
        if (Math.hypot(x - 11.5, (y - 9) * 1.2) < 4.8) { tiles[y * W + x] = 'grass'; solid[y * W + x] = 0 }
      }
    }
    paintLine(tiles, W, H, 12, 13, 12, 16, 'boardwalk', 0.9)
    const places = { [locId]: { tx: 12.0, ty: 9.5, r: 3.6, name: '沼泽·浮岛' } }
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'boardwalk',
      anchors: { 'loc:marsh_edge': [12.0, 15.8] },
    })
    return finalizeMap({
      key: 'outdoor:沼泽·浮岛', area: '沼泽·浮岛', subLabel: '沼泽·浮岛', indoor: false,
      biome: 'marsh', region: 'marsh', ambient: 'mist', W, H, tiles, solid,
      props: [
        { kind: 'lilyPad', tx: 6.2, ty: 7.5 }, { kind: 'lilyPad', tx: 18.0, ty: 11.2 },
        { kind: 'reeds', tx: 8.4, ty: 6.8 }, { kind: 'reeds', tx: 15.4, ty: 11.5 },
        { kind: 'fogWisp', tx: 12.0, ty: 8.0 },
      ],
      places, exits,
      startAt: { tx: 12.0, ty: 10.6 },
      particles: ['rain', 'mist', 'fireflies'],
      factKey: 'marsh_float',
    })
  }
  // 南边沼泽主体（沼泽边缘 + 沼泽深处）
  const W = 30, H = 22
  const { tiles, solid } = makeOutdoorBase(W, H, 'marsh', 'marshWater')
  // 水塘与架空木栈道
  paintRect(tiles, solid, W, H, 4, 10, 9, 16, 'marshWater', true)
  paintRect(tiles, solid, W, H, 20, 12, 25, 18, 'marshWater', true)
  paintLine(tiles, W, H, 15, 2, 15, 19, 'boardwalk', 1.1)
  paintLine(tiles, W, H, 3, 11, 27, 11, 'boardwalk', 1.0)
  const places = {
    'loc:marsh_edge': { tx: 15.0, ty: 8.8, r: 3.6, name: '沼泽·边缘' },
    'loc:marsh_deep': { tx: 15.0, ty: 15.8, r: 3.6, name: '沼泽·深处' },
  }
  const exits = buildExitsFromWays(new Set(['loc:marsh_edge', 'loc:marsh_deep']), worldMap, names, {
    W, H, tiles, solid, places, pathTile: 'boardwalk',
    anchors: {
      'loc:liudu_gate': [15.0, 2.8],
      'loc:witch_hut': [3.2, 8.2],
      'loc:wreck': [26.8, 8.2],
      'loc:marsh_tree': [4.8, 17.5],
      'loc:marsh_float': [25.6, 17.5],
    },
  })
  return finalizeMap({
    key: 'outdoor:南边沼泽', area: '南边沼泽', subLabel: '南边沼泽', indoor: false,
    biome: 'marsh', region: 'marsh', ambient: 'mist', W, H, tiles, solid,
    props: [
      { kind: 'willow', tx: 11.2, ty: 6.4 }, { kind: 'deadTree', tx: 21.4, ty: 6.8 },
      { kind: 'reeds', tx: 11.8, ty: 12.6 }, { kind: 'reeds', tx: 18.6, ty: 14.0 },
      { kind: 'reeds', tx: 12.2, ty: 17.2 }, { kind: 'lilyPad', tx: 6.5, ty: 13.0 },
      { kind: 'lilyPad', tx: 22.8, ty: 14.8 }, { kind: 'fogWisp', tx: 16.2, ty: 15.0 },
      { kind: 'lantern', tx: 13.4, ty: 4.8, glow: true },
    ],
    places, exits,
    home: {
      'char:frog': ['loc:marsh_edge', 12.2, 9.6],
      'item:a28_mud_words': ['loc:marsh_deep', 16.8, 16.2],
    },
    startAt: { tx: 15.0, ty: 6.5 },
    particles: ['rain', 'mist', 'fireflies'],
    factKey: 'marsh_main',
  })
}

// ============================================================================
// 七、西关外、三棵树（村子/水闸/磨坊）与柳渡周边（灰窑/西野）
// ============================================================================
function buildWestAndOutskirts(locId, areaName, worldMap, names) {
  if (locId === 'loc:post_stop') {
    const W = 16, H = 11
    const { tiles, solid } = makeIndoorBase(W, H, 'wood', 'inWallPlaster', [8])
    paintRect(tiles, solid, W, H, 2, 3, 6, 8, 'hayFloor', false)
    solid[4 * W + 11] = 1
    const doors = buildIndoorDoors(locId, '西关外', worldMap, names, W, H, tiles, solid, {
      'loc:west_road': { tx: 8.1, ty: 9.1, wall: 'south' },
      'loc:milestone': { tx: 2.1, ty: 6.2, wall: 'west' },
    })
    return finalizeMap({
      key: 'indoor:loc:post_stop', area: '西关外', subLabel: '西关·驿铺', indoor: true, indoorLoc: locId,
      biome: 'road', region: 'west', ambient: 'warm', W, H, tiles, solid,
      props: [
        { kind: 'stableStall', tx: 4.2, ty: 4.2 },
        { kind: 'ledgerDesk', tx: 11.4, ty: 5.0 },
        { kind: 'candle', tx: 11.4, ty: 4.2, animated: true, glow: true },
        { kind: 'bookshelf', tx: 8.0, ty: 3.3 },
        { kind: 'crate', tx: 12.6, ty: 7.8 },
      ],
      places: { [locId]: { tx: 8.5, ty: 6.8, r: 5.0, name: '西关·驿铺' } },
      doors,
      home: {
        'char:nie_wu': ['loc:post_stop', 10.6, 6.2],
        'item:ledger': ['loc:post_stop', 11.8, 5.8],
        'item:old_pin': ['loc:post_stop', 6.0, 6.4],
      },
      startAt: { tx: 8.1, ty: 8.0 },
      factKey: 'post_stop',
    })
  }
  if (areaName === '西关外') {
    const W = 30, H = 20
    const { tiles, solid } = makeOutdoorBase(W, H, 'grass', 'wild')
    paintLine(tiles, W, H, 2, 12, 28, 12, 'mud', 1.5)
    paintRect(tiles, solid, W, H, 11, 3, 17, 7, 'grass', true)
    const places = {
      'loc:milestone': { tx: 8.5, ty: 12.2, r: 3.5, name: '西关·界碑' },
      'loc:west_road': { tx: 21.0, ty: 12.2, r: 3.8, name: '西关·驿道' },
    }
    const doors = [{ to: 'loc:post_stop', tx: 14.5, ty: 8.0, label: '进 · 西关驿铺' }]
    const exits = buildExitsFromWays(new Set(['loc:west_road', 'loc:milestone', 'loc:post_stop']), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'road',
      anchors: { 'loc:silver_gate': [27.4, 12.2], 'loc:three_trees': [2.6, 12.2] },
    })
    return finalizeMap({
      key: 'outdoor:西关外', area: '西关外', subLabel: '西关外·驿道', indoor: false,
      biome: 'road', region: 'west', ambient: 'cool', W, H, tiles, solid,
      buildings: [{ kind: 'postStation', tx: 14.5, ty: 7.6, doorTo: 'loc:post_stop' }],
      props: [
        { kind: 'lantern', tx: 17.5, ty: 8.4, glow: true },
        { kind: 'tree', tx: 5.8, ty: 7.2 }, { kind: 'tree', tx: 23.6, ty: 7.6 },
        { kind: 'bush', tx: 11.4, ty: 16.0 }, { kind: 'rock', tx: 18.6, ty: 16.2 },
      ],
      places, doors, exits,
      home: {
        'item:boundary_stone': ['loc:milestone', 8.5, 10.6],
        'char:lao_jiao': ['loc:milestone', 6.8, 13.2],
        'item:cart': ['loc:west_road', 22.0, 10.6],
        'char:a_sang': ['loc:west_road', 19.6, 12.0],
        'char:xiao_man': ['loc:west_road', 22.4, 12.4],
      },
      startAt: { tx: 21.0, ty: 13.6 },
      particles: ['rain'],
      factKey: 'west_pass',
    })
  }
  if (locId === 'loc:three_trees') {
    const W = 28, H = 20
    const { tiles, solid } = makeOutdoorBase(W, H, 'grass', 'wild')
    paintLine(tiles, W, H, 14, 11, 26, 11, 'road', 1.2)
    paintLine(tiles, W, H, 14, 11, 14, 2, 'road', 1.1)
    paintRect(tiles, solid, W, H, 19, 3, 25, 7, 'grass', true)
    paintRect(tiles, solid, W, H, 4, 3, 9, 7, 'grass', true)
    paintRect(tiles, solid, W, H, 4, 12, 9, 15, 'grass', true)
    const places = { [locId]: { tx: 14.0, ty: 11.8, r: 4.5, name: '三棵树' } }
    const doors = [{ to: 'loc:tt_mill', tx: 21.6, ty: 8.1, label: '进 · 三棵树磨坊' }]
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'road', skipLocs: new Set(['loc:tt_mill']),
      anchors: { 'loc:milestone': [25.6, 11.5], 'loc:tt_head': [14.0, 2.8] },
    })
    return finalizeMap({
      key: 'outdoor:三棵树', area: '三棵树', subLabel: '三棵树', indoor: false,
      biome: 'village', region: 'three_trees', ambient: 'cool', W, H, tiles, solid,
      buildings: [
        { kind: 'watermill', tx: 22.0, ty: 7.7, doorTo: 'loc:tt_mill' },
        { kind: 'cottageBoarded', tx: 6.8, ty: 7.4 },
        { kind: 'genericHouse', tx: 6.8, ty: 15.6 },
      ],
      props: [
        // 村中并排的三棵古树 + 新盖井台（直取 a18-three-trees）
        { kind: 'tree', tx: 11.4, ty: 9.2 }, { kind: 'tree', tx: 14.0, ty: 8.8 }, { kind: 'tree', tx: 16.6, ty: 9.2 },
        { kind: 'wellCapped', tx: 14.0, ty: 11.4 },
        { kind: 'bush', tx: 19.2, ty: 15.6 }, { kind: 'lantern', tx: 19.0, ty: 8.6, glow: true },
      ],
      places, doors, exits,
      home: {
        'char:tt_dou': ['loc:three_trees', 19.8, 9.6],
        'char:a_sang_tt': ['loc:three_trees', 12.6, 13.2],
        'char:xiao_man_tt': ['loc:three_trees', 14.8, 13.4],
      },
      startAt: { tx: 16.5, ty: 12.2 },
      particles: ['rain'],
      factKey: 'three_trees',
    })
  }
  if (locId === 'loc:tt_head') {
    const W = 24, H = 18
    const { tiles, solid } = makeOutdoorBase(W, H, 'grass', 'wild')
    // 急湍渠水与渠首木桩水闸
    paintRect(tiles, solid, W, H, 3, 5, 20, 8, 'waterCanal', true)
    paintRect(tiles, solid, W, H, 10, 4, 14, 9, 'pier', false)
    const places = { [locId]: { tx: 12.0, ty: 11.2, r: 4.0, name: '三棵树·水闸' } }
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'mud',
      anchors: { 'loc:three_trees': [12.0, 15.8] },
    })
    return finalizeMap({
      key: 'outdoor:三棵树·水闸', area: '三棵树·水闸', subLabel: '三棵树·水闸', indoor: false,
      biome: 'river', region: 'three_trees', ambient: 'damp', W, H, tiles, solid,
      buildings: [{ kind: 'shanty', tx: 6.2, ty: 12.2 }],
      props: [
        { kind: 'willow', tx: 18.4, ty: 11.6 },
        { kind: 'reeds', tx: 6.2, ty: 9.2 }, { kind: 'reeds', tx: 17.6, ty: 9.2 },
      ],
      places, exits,
      home: {
        'item:tt_headgate': ['loc:tt_head', 12.0, 8.6],
        'char:tt_ran': ['loc:tt_head', 10.6, 10.6],
      },
      startAt: { tx: 12.0, ty: 13.2 },
      particles: ['rain'],
      factKey: 'tt_head',
    })
  }
  if (locId === 'loc:tt_mill') {
    const W = 15, H = 12
    const { tiles, solid } = makeIndoorBase(W, H, 'saltFloor', 'inWallWood', [7])
    solid[5 * W + 7] = 1
    const doors = buildIndoorDoors(locId, '三棵树·磨坊', worldMap, names, W, H, tiles, solid, {
      'loc:three_trees': { tx: 7.1, ty: 10.1, wall: 'south' },
    })
    return finalizeMap({
      key: 'indoor:loc:tt_mill', area: '三棵树·磨坊', subLabel: '三棵树·磨坊', indoor: true, indoorLoc: locId,
      biome: 'village', region: 'three_trees', ambient: 'dim', W, H, tiles, solid,
      props: [
        { kind: 'quernMill', tx: 7.5, ty: 5.8 },
        { kind: 'waterTrough', tx: 3.8, ty: 4.5 },
        { kind: 'crate', tx: 11.4, ty: 4.6 }, { kind: 'barrel', tx: 11.4, ty: 7.4 },
        { kind: 'lantern', tx: 4.8, ty: 3.4, glow: true },
      ],
      places: { [locId]: { tx: 7.5, ty: 7.6, r: 4.8, name: '三棵树·磨坊' } },
      doors,
      home: {
        'char:tt_quan': ['loc:tt_mill', 6.4, 8.4],
        'item:tt_quern': ['loc:tt_mill', 7.5, 6.6],
      },
      startAt: { tx: 7.1, ty: 8.8 },
      particles: ['dust'],
      factKey: 'tt_mill',
    })
  }
  if (locId === 'loc:kiln_shed') {
    const W = 24, H = 17
    const { tiles, solid } = makeOutdoorBase(W, H, 'ash', 'wild')
    paintRect(tiles, solid, W, H, 7, 3, 15, 7, 'ash', true)
    const places = { [locId]: { tx: 12.0, ty: 10.6, r: 4.2, name: '柳渡·灰窑棚' } }
    const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
      W, H, tiles, solid, places, pathTile: 'road',
      anchors: { 'loc:liudu_gate': [12.0, 14.8] },
    })
    return finalizeMap({
      key: 'outdoor:柳渡·灰窑', area: '柳渡·灰窑', subLabel: '柳渡·灰窑棚', indoor: false,
      biome: 'village', region: 'liudu', ambient: 'forge', W, H, tiles, solid,
      buildings: [{ kind: 'kilnHouse', tx: 11.5, ty: 7.6 }],
      props: [
        { kind: 'lantern', tx: 7.8, ty: 8.4, glow: true },
        { kind: 'tree', tx: 4.6, ty: 12.6 }, { kind: 'rock', tx: 19.4, ty: 12.0 },
      ],
      lights: [{ tx: 9.8, ty: 6.8, kind: 'furnace', radius: 46, color: '#ff9030', flicker: true }],
      places, exits,
      home: {
        'char:kiln_master': ['loc:kiln_shed', 10.6, 9.6],
        'item:kiln_stack': ['loc:kiln_shed', 15.6, 9.4],
        'item:kiln_wood': ['loc:kiln_shed', 17.6, 11.4],
      },
      smokeSpots: [[9.6, 3.0]],
      sparkSpots: [[9.8, 6.8]],
      startAt: { tx: 12.0, ty: 12.6 },
      particles: ['rain', 'embers'],
      factKey: 'kiln_shed',
    })
  }
  // 柳渡·西野
  const W = 24, H = 18
  const { tiles, solid } = makeOutdoorBase(W, H, 'grass', 'wild')
  paintRect(tiles, solid, W, H, 5, 5, 17, 13, 'farmland', false)
  const places = { [locId]: { tx: 12.0, ty: 10.2, r: 4.2, name: '柳渡·西野' } }
  const exits = buildExitsFromWays(new Set([locId]), worldMap, names, {
    W, H, tiles, solid, places, pathTile: 'mud',
    anchors: { 'loc:liudu_gate': [21.6, 10.2] },
  })
  return finalizeMap({
    key: 'outdoor:柳渡·西野', area: '柳渡·西野', subLabel: '柳渡·西野', indoor: false,
    biome: 'village', region: 'liudu', ambient: 'cool', W, H, tiles, solid,
    props: [
      { kind: 'scarecrow', tx: 11.5, ty: 9.2 },
      { kind: 'brokenFence', tx: 8.0, ty: 5.5 }, { kind: 'brokenFence', tx: 14.5, ty: 13.6 },
      { kind: 'tree', tx: 4.6, ty: 14.2 }, { kind: 'willow', tx: 19.2, ty: 6.2 },
    ],
    places, exits,
    home: {
      'char:lao_jian': ['loc:west_field', 14.6, 10.0],
      'item:seed_sack': ['loc:west_field', 15.8, 11.2],
    },
    startAt: { tx: 18.2, ty: 10.2 },
    particles: ['rain'],
    factKey: 'west_field',
  })
}

// ============================================================================
// 统一入口：按 locId / areaName 分发精绘地标图（未命中时返回 null 交由 maps.js 通用生成器）
// ============================================================================
export function buildLandmarkMap(locId, areaName, worldMap, names = {}, facts = new Set()) {
  // 1. 银冠堡
  if (locId === 'loc:castle_gate') return buildCastleGate(worldMap, names, facts)
  if (locId === 'loc:castle_hall') return buildCastleHall(worldMap, names)
  if (locId === 'loc:king_room') return buildKingRoom(worldMap, names)
  if (locId === 'loc:castle_stair') return buildCastleStair(worldMap, names)
  if (locId === 'loc:castle_backyard') return buildCastleBackyard(worldMap, names)
  if (locId === 'loc:castle_kitchen' || locId === 'loc:castle_watch' || locId === 'loc:castle_stable') {
    return buildCastleBackRooms(locId, worldMap, names)
  }

  // 2. 银冠城主城、药市、大教堂、金鹿、大市集、药市后巷
  if (locId === 'loc:silver_gate') return buildSilverGate(worldMap, names)
  if (locId === 'loc:herb_market') return buildHerbMarket(worldMap, names)
  if (locId === 'loc:big_chapel' || locId === 'loc:chapel_bell' || locId === 'loc:chapel_cellar') {
    return buildCathedralComplex(locId, worldMap, names)
  }
  if (locId === 'loc:golden_deer' || locId === 'loc:golden_deer_landing' || locId === 'loc:golden_deer_room') {
    return buildGoldenDeerComplex(locId, worldMap, names, facts)
  }
  if (areaName === '银冠城市集') return buildSilverMarket(locId, worldMap, names)
  if (areaName === '银冠城·药市后巷') return buildPawnLane(locId, worldMap, names)

  // 3. 南仓群、北门群、城南河沿与南塘
  if (['银冠城南仓', '银冠城·南仓巷', '银冠城·后巷', '银冠城·饭铺', '银冠城·盐行', '银冠城·盐仓'].includes(areaName)) {
    return buildGranaryCluster(locId, areaName, worldMap, names)
  }
  if (areaName === '银冠城北门' || areaName === '北门外') {
    return buildNorthGateCluster(locId, areaName, worldMap, names)
  }
  if (['城南河沿', '城南·水门外', '南塘', '南塘·烂泥滩'].includes(areaName)) {
    return buildSouthWatergateCluster(locId, areaName, worldMap, names)
  }

  // 4. 河东、雨神庙、沿河、静湖
  if (['河东', '河东·雨神庙', '静湖', '沿河', '沿河·小径', '沿河·旧营', '沿河·南头'].includes(areaName)) {
    return buildEastRiverLake(locId, areaName, worldMap, names, facts)
  }

  // 5. 官道、石桥、驿亭、荒丘、黑松林
  if (['官道', '石桥', '官道·驿亭', '荒丘', '荒丘地洞', '黑松林', '黑松林·狼窝'].includes(areaName)) {
    return buildRoadAndWilds(locId, areaName, worldMap, names)
  }

  // 6. 沼泽群
  if (['南边沼泽', '沼泽·巫婆屋', '沼泽·巫婆屋·屋里', '沼泽·沉船', '沼泽枯树', '沼泽·浮岛'].includes(areaName)) {
    return buildMarshCluster(locId, areaName, worldMap, names)
  }

  // 7. 西关外、三棵树与柳渡周边
  if (['西关外', '三棵树', '三棵树·水闸', '三棵树·磨坊', '柳渡·灰窑', '柳渡·西野'].includes(areaName)) {
    return buildWestAndOutskirts(locId, areaName, worldMap, names)
  }

  return null
}

export { buildIndoorDoors, finalizeMap }
