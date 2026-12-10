// 右下角实时像素小地图 + 点击展开的大地图（全 52 区本区地图 + 交互式 8 片区世界路网总览）

import { buildLiuduOverview, buildSceneMap, buildTutorialMap, isIndoorPlace } from './maps.js'
import * as Sprites from './sprites.js'

const TILE = Sprites.TILE ?? 16
const BUILDINGS = Sprites.BUILDINGS ?? {}
const portraitDataUrl = Sprites.portraitDataUrl

const DIR_CN = { east: '东', west: '西', north: '北', south: '南', up: '上', down: '下', in: '里', out: '外' }
const DIR_VEC = {
  north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0],
  up: [0.7, -0.7], down: [-0.7, 0.7], in: [0.8, 0.5], out: [-0.8, 0.5],
}

const BIOME_CN = {
  village: '村镇', river: '河岸', road: '官道', marsh: '沼泽', forest: '密林',
  barrow: '荒丘', cave: '地洞', city: '王城', castle: '王堡', lake: '静湖',
  farmland: '乡野', shrine: '古庙', ruins: '遗迹', indoor: '室内',
}

// 兼容原有地砖 + @art-maps 新增全地貌地砖颜色（并优先读取 Sprites.TILE_COLORS）
export const TILE_MINI_COLOR = {
  grass: '#58714a', wild: '#3d5336', forest: '#344831',
  road: '#a18765', cobble: '#8c887e', stone: '#70737b',
  plaza: '#9a968c', marble: '#b4b1a6', mossStone: '#657263',
  chapelFloor: '#686b74', forgeFloor: '#514d50', saltFloor: '#9d9a92', hayFloor: '#9c864e',
  sand: '#bfa982', farmland: '#786242', mud: '#52493b', ash: '#59575c',
  water: '#40626d', shallow: '#64858a', marshWater: '#3a5954', waterCanal: '#476b78',
  pier: '#856749', boardwalk: '#8a6d4b', bridgeStone: '#86837c',
  wood: '#846446', woodDark: '#634a34', stairStone: '#8a8c94', stairWood: '#96724c',
  carpet: '#9a413e', carpetRoyal: '#8f2e38', carpetBlue: '#3c587a', doormat: '#d4af6a',
  inWallWood: '#46372a', inWallStone: '#43464f', inWallBrick: '#593a30',
  inWallCastle: '#4d505c', inWallPlaster: '#6e685e', inWallCave: '#37353d', castleWall: '#525561',
  void: '#121318', marsh: '#3c5044', cave: '#383640', wall: '#4b4952',
}

export function getTileMiniColor(tile) {
  if (!tile) return '#556c48'
  const fromSprites = Sprites.TILE_COLORS?.[tile]
  if (fromSprites) return fromSprites
  if (TILE_MINI_COLOR[tile]) return TILE_MINI_COLOR[tile]
  if (/water|canal|river|lake/i.test(tile)) return '#40626d'
  if (/marsh|mud|bog/i.test(tile)) return '#3e5346'
  if (/carpet|rug/i.test(tile)) return '#92383a'
  if (/wall|pillar/i.test(tile)) return '#464852'
  if (/wood|plank|pier|board|stair/i.test(tile)) return '#846446'
  if (/stone|cobble|marble|plaza|castle|bridge|brick/i.test(tile)) return '#7c7e84'
  return '#556c48'
}

function getBuildingMiniColor(kind = '') {
  if (/chapel|shrine|cathedral|bell|temple/i.test(kind)) return '#7a8796'
  if (/forge|kiln|furnace/i.test(kind)) return '#a65c48'
  if (/castle|tower|gate|keep|wall/i.test(kind)) return '#8a8e9c'
  if (/market|stall|shop|salt|cooper|butcher/i.test(kind)) return '#b88f54'
  if (/hut|witch|mill/i.test(kind)) return '#7b6b52'
  return '#b29b64'
}

// 本地兜底片区与 52 区坐标（即使遇到旧版 /meta.json 也能呈现完整无重叠路网）
const FALLBACK_REGIONS = [
  { id: 'liudu', name: '柳渡乡野', color: '#6b9a6f', accent: '#98cb9c' },
  { id: 'marsh', name: '南边沼泽', color: '#4d7d73', accent: '#79b3a7' },
  { id: 'river_east', name: '灰水河东与静湖', color: '#5889a8', accent: '#88bddc' },
  { id: 'road_wilds', name: '官道与荒野', color: '#a5885c', accent: '#d4b481' },
  { id: 'silver_city', name: '银冠城', color: '#c99b52', accent: '#f2ca7e' },
  { id: 'silver_castle', name: '银冠堡', color: '#b66858', accent: '#e08f7e' },
  { id: 'west_pass', name: '西关与三棵树', color: '#8a789d', accent: '#b8a5cc' },
  { id: 'south_tang', name: '城南与南塘', color: '#6e8770', accent: '#99b89b' },
]

const FALLBACK_AREA_POS = {
  '柳渡': { region: 'liudu', x: -340, y: 315, landmark: true },
  '柳渡·西野': { region: 'liudu', x: -530, y: 325 },
  '柳渡·灰窑': { region: 'liudu', x: -515, y: 265 },
  '南边沼泽': { region: 'marsh', x: -340, y: 405, landmark: true },
  '沼泽枯树': { region: 'marsh', x: -535, y: 390 },
  '沼泽·巫婆屋': { region: 'marsh', x: -510, y: 465, landmark: true },
  '沼泽·巫婆屋·屋里': { region: 'marsh', x: -645, y: 520 },
  '沼泽·沉船': { region: 'marsh', x: -290, y: 495 },
  '沼泽·浮岛': { region: 'marsh', x: -135, y: 465 },
  '河东': { region: 'river_east', x: -65, y: 315, landmark: true },
  '河东·雨神庙': { region: 'river_east', x: 105, y: 275 },
  '静湖': { region: 'river_east', x: 265, y: 315, landmark: true },
  '沿河': { region: 'river_east', x: 35, y: 395 },
  '沿河·小径': { region: 'river_east', x: 185, y: 405 },
  '沿河·旧营': { region: 'river_east', x: 340, y: 410 },
  '沿河·南头': { region: 'river_east', x: 490, y: 410 },
  '官道': { region: 'road_wilds', x: -70, y: 215, landmark: true },
  '石桥': { region: 'road_wilds', x: -85, y: 125, landmark: true },
  '官道·驿亭': { region: 'road_wilds', x: -255, y: 110 },
  '荒丘': { region: 'road_wilds', x: -265, y: 205, landmark: true },
  '荒丘地洞': { region: 'road_wilds', x: -425, y: 190 },
  '黑松林': { region: 'road_wilds', x: 145, y: 195, landmark: true },
  '黑松林·狼窝': { region: 'road_wilds', x: 310, y: 195 },
  '银冠城西门': { region: 'silver_city', x: -35, y: -135, landmark: true },
  '银冠城': { region: 'silver_city', x: 85, y: -245, landmark: true },
  '银冠城药市': { region: 'silver_city', x: 170, y: -165, landmark: true },
  '银冠城·药市后巷': { region: 'silver_city', x: 350, y: -165 },
  '银冠城·金鹿': { region: 'silver_city', x: -235, y: -120 },
  '银冠城·金鹿楼上': { region: 'silver_city', x: -345, y: -190 },
  '银冠城·金鹿客房': { region: 'silver_city', x: -395, y: -265 },
  '银冠城市集': { region: 'silver_city', x: 195, y: -75, landmark: true },
  '银冠城南仓': { region: 'silver_city', x: -180, y: -35, landmark: true },
  '银冠城·南仓巷': { region: 'silver_city', x: -20, y: -10 },
  '银冠城·盐行': { region: 'silver_city', x: -225, y: 40 },
  '银冠城·盐仓': { region: 'silver_city', x: -95, y: 65 },
  '银冠城·后巷': { region: 'silver_city', x: 55, y: 60 },
  '银冠城·饭铺': { region: 'silver_city', x: 175, y: 10 },
  '银冠城北门': { region: 'silver_city', x: -145, y: -215 },
  '北门外': { region: 'silver_city', x: -205, y: -290 },
  '银冠堡': { region: 'silver_castle', x: 0, y: -345, landmark: true },
  '银冠堡·大厅': { region: 'silver_castle', x: -175, y: -355 },
  '银冠堡·堡后': { region: 'silver_castle', x: 185, y: -325 },
  '银冠堡·后廊': { region: 'silver_castle', x: 195, y: -405 },
  '银冠堡楼上': { region: 'silver_castle', x: 0, y: -455, landmark: true },
  '西关外': { region: 'west_pass', x: -405, y: -85, landmark: true },
  '三棵树': { region: 'west_pass', x: -555, y: -85, landmark: true },
  '三棵树·水闸': { region: 'west_pass', x: -570, y: -170 },
  '三棵树·磨坊': { region: 'west_pass', x: -625, y: -15 },
  '城南河沿': { region: 'south_tang', x: 350, y: 5, landmark: true },
  '城南·水门外': { region: 'south_tang', x: 475, y: 75 },
  '南塘': { region: 'south_tang', x: 505, y: 170, landmark: true },
  '南塘·烂泥滩': { region: 'south_tang', x: 535, y: 260 },
}

// 一次性注入大地图扩展样式（确保无需修改 style.css 也立即可用，且允许 style.css 覆盖）
function ensureAtlasStyles() {
  if (typeof document === 'undefined' || document.getElementById('mapview-atlas-style')) return
  const st = document.createElement('style')
  st.id = 'mapview-atlas-style'
  st.textContent = `
    .bm-world-toolbar {
      position: absolute; top: 10px; left: 10px; right: 10px; z-index: 4;
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      pointer-events: none;
    }
    .bm-wt-group {
      display: inline-flex; align-items: center; gap: 4px; pointer-events: auto;
      background: rgba(16, 17, 23, 0.88); border: 1px solid rgba(200, 190, 168, 0.22);
      border-radius: 5px; padding: 3px 5px; backdrop-filter: blur(4px);
    }
    .bm-wt-btn {
      background: transparent; color: #b7afa0; border: 1px solid transparent;
      border-radius: 4px; padding: 3px 8px; font-size: 11.5px; font-weight: 600;
      font-family: inherit; cursor: pointer; line-height: 1.3;
    }
    .bm-wt-btn:hover { color: #f4ebd8; background: rgba(255,255,255,0.06); }
    .bm-wt-btn.on { color: #ffe7a4; background: rgba(230, 184, 92, 0.2); border-color: rgba(230, 184, 92, 0.4); }
    .bm-world-hint {
      position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%);
      z-index: 5; pointer-events: none; white-space: nowrap;
      background: rgba(15, 16, 22, 0.84); border: 1px solid rgba(255,255,255,0.08);
      border-radius: 999px; padding: 4px 12px; font-size: 11px; color: #8c867b;
    }
    #bigmap-world-svg { cursor: grab; user-select: none; touch-action: none; }
    #bigmap-world-svg.dragging { cursor: grabbing; }
    .wm-river { fill: none; stroke: rgba(74, 126, 146, 0.34); stroke-width: 14; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
    .wm-river-core { fill: none; stroke: rgba(114, 168, 190, 0.28); stroke-width: 4; stroke-dasharray: 8 7; pointer-events: none; }
    .wm-hull { fill-opacity: 0.085; stroke-opacity: 0.32; stroke-width: 1.6; stroke-dasharray: 6 5; pointer-events: none; }
    .wm-hull-label { font-size: 13px; font-weight: 700; opacity: 0.72; pointer-events: none; letter-spacing: 0.06em; }
    .wm-edge { stroke: #5b5a54; stroke-width: 2; opacity: 0.72; transition: stroke 0.14s, opacity 0.14s; }
    .wm-edge.act { stroke: #6a9bb5; stroke-dasharray: 5 4; }
    .wm-edge.frontier { opacity: 0.45; stroke-dasharray: 3 4; }
    .wm-edge.wm-path { stroke: #e8be62; stroke-width: 3.4; opacity: 0.98; stroke-dasharray: none; }
    .wm-node { cursor: pointer; }
    .wm-node rect { fill: #20232d; stroke: #55596d; stroke-width: 1.6; transition: fill 0.12s, stroke 0.12s; }
    .wm-node text { fill: #e3dbca; font-size: 12.5px; font-weight: 600; pointer-events: none; }
    .wm-node.landmark rect { fill: #262936; stroke: #767267; stroke-width: 1.9; }
    .wm-node.visited rect { fill: #242934; stroke: #8a7f67; }
    .wm-node.unknown rect { fill: #181a22; stroke: #404456; stroke-dasharray: 4 3; }
    .wm-node.unknown text { fill: #8c8880; }
    .wm-node.can rect { fill: #1e2d39; stroke: #7ec4e2; stroke-width: 2.1; }
    .wm-node.can text { fill: #dff3fc; }
    .wm-node.can:hover rect { fill: #283d4d; stroke: #a8dcf2; }
    .wm-node.here rect { fill: #3f2f1c; stroke: #f0c465; stroke-width: 2.6; }
    .wm-node.here text { fill: #fff1c2; }
    .wm-node.selected rect { stroke: #ffe49c; stroke-width: 2.6; filter: drop-shadow(0 0 6px rgba(230, 184, 92, 0.42)); }
    .wm-node.wm-path-node rect { stroke: #e6b85c; stroke-width: 2.2; }
    .wm-node:hover rect { stroke: #e6b85c; }
    .wm-lead-ring { fill: none; stroke: #f5cc66; stroke-width: 1.8; opacity: 0.85; pointer-events: none; }
    .wm-lead-pip { fill: #f5cc66; stroke: #1a1610; stroke-width: 1.2; pointer-events: none; }
    .wm-here-ring { fill: none; stroke: #f0c465; stroke-width: 1.8; opacity: 0.65; pointer-events: none; }
    .wm-node-sub { font-size: 9.5px; fill: #9bb4c2; pointer-events: none; }
    .map-pin.lead { border-color: #f4cc6a; box-shadow: 0 0 0 2px rgba(244, 204, 106, 0.28), 0 3px 10px rgba(0,0,0,0.48); }
    .map-pin.unvisited { border-style: dashed; opacity: 0.88; }
    .pin-lead-star { color: #ffd970; font-size: 11px; }
    .bm-reg-pill {
      display: inline-flex; align-items: center; gap: 5px;
      font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 3px;
      border: 1px solid rgba(255,255,255,0.16); width: fit-content;
    }
    .bm-route-box {
      font-size: 12px; line-height: 1.55; color: #d7ccb6;
      background: rgba(230, 184, 92, 0.08); border-left: 2px solid #e6b85c;
      padding: 6px 9px; border-radius: 0 4px 4px 0;
    }
    .bm-place-list { display: flex; flex-direction: column; gap: 4px; }
    .bm-place-item {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      font-size: 12px; padding: 4px 7px; border-radius: 4px;
      background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06);
      color: #dfd6c5;
    }
    .bm-place-item.btn { cursor: pointer; width: 100%; font-family: inherit; text-align: left; }
    .bm-place-item.btn:hover { border-color: #e6b85c; background: rgba(230, 184, 92, 0.1); }
    .bm-place-item.here { border-color: rgba(230, 184, 92, 0.5); color: #ffe7a8; }
    .bm-place-tag { font-size: 10.5px; color: #8c867b; }
    .dot-lead { background: #f5cc66; border: 1px solid #3a2d10; }
    .dot-can { background: #7ec4e2; }
  `
  // 插在 head 最前作为兜底样式，不覆盖 style.css 的自定义样式
  if (typeof document.head.prepend === 'function') document.head.prepend(st)
  else document.head.appendChild(st)
}

// ============================================================================
// 1. 右下角实时小地图渲染器（离屏静态缓存 + 增量脏检查 + 线索脉冲 + 图例开关）
// ============================================================================
export class MinimapRenderer {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.staticCanvas = null
    this.mapKey = ''
    this.layout = null
    this.showLegend = false
    this.lastSig = ''
    this.lastRenderAt = 0
  }

  setLegend(on) {
    this.showLegend = Boolean(on)
    this.lastSig = ''
  }

  toggleLegend() {
    this.showLegend = !this.showLegend
    this.lastSig = ''
    return this.showLegend
  }

  bake(map) {
    const W = this.canvas.width, H = this.canvas.height
    const pad = 6
    const scale = Math.min((W - pad * 2) / map.W, (H - pad * 2) / map.H)
    const dw = Math.round(map.W * scale), dh = Math.round(map.H * scale)
    const ox = Math.round((W - dw) / 2), oy = Math.round((H - dh) / 2)

    // 先按 1px/tile 烘焙原始像素地貌
    const tiny = document.createElement('canvas')
    tiny.width = map.W
    tiny.height = map.H
    const tg = tiny.getContext('2d')
    for (let y = 0; y < map.H; y++) {
      for (let x = 0; x < map.W; x++) {
        tg.fillStyle = getTileMiniColor(map.tiles[y * map.W + x])
        tg.fillRect(x, y, 1, 1)
      }
    }
    for (const b of map.buildings || []) {
      const sp = BUILDINGS[b.kind]
      const bw = sp ? Math.max(2, Math.round(sp.width / TILE)) : 4
      const bh = sp ? Math.max(2, Math.round(sp.height / TILE * 0.65)) : 3
      tg.fillStyle = getBuildingMiniColor(b.kind)
      tg.fillRect(Math.round(b.tx - bw / 2), Math.round(b.ty - bh), bw, bh)
    }

    // 再一次性缩放并叠加静态门点/出口点与框线到全尺寸离屏缓存，每帧只需 1 次 drawImage
    const sc = document.createElement('canvas')
    sc.width = W; sc.height = H
    const g = sc.getContext('2d')
    g.fillStyle = '#111218'
    g.fillRect(0, 0, W, H)
    g.imageSmoothingEnabled = false
    g.drawImage(tiny, ox, oy, dw, dh)

    g.strokeStyle = 'rgba(230, 210, 170, 0.14)'
    g.lineWidth = 1
    g.strokeRect(ox + 0.5, oy + 0.5, dw - 1, dh - 1)

    const mx = (tx) => ox + tx * scale
    const my = (ty) => oy + ty * scale

    // 推门入口点（暖金带暗边）
    for (const dr of map.doors || []) {
      const x = Math.round(mx(dr.tx)), y = Math.round(my(dr.ty))
      g.fillStyle = '#19140c'
      g.fillRect(x - 3, y - 3, 6, 6)
      g.fillStyle = dr.exitIndoor ? '#e8b95c' : '#f2c864'
      g.fillRect(x - 2, y - 2, 4, 4)
    }

    // 跨区/切区出口点（青蓝小菱形）
    for (const ex of map.exits || []) {
      const x = Math.round(mx(ex.tx)), y = Math.round(my(ex.ty))
      g.fillStyle = '#0f1b24'
      g.beginPath()
      g.moveTo(x, y - 4); g.lineTo(x + 4, y); g.lineTo(x, y + 4); g.lineTo(x - 4, y)
      g.closePath(); g.fill()
      g.fillStyle = '#7ec4e2'
      g.beginPath()
      g.moveTo(x, y - 2.8); g.lineTo(x + 2.8, y); g.lineTo(x, y + 2.8); g.lineTo(x - 2.8, y)
      g.closePath(); g.fill()
    }

    // 右上角微缩指北标记
    g.fillStyle = 'rgba(220, 212, 194, 0.52)'
    g.font = '700 8px ui-monospace, Consolas, monospace'
    g.textAlign = 'right'
    g.fillText('N', W - 5, 11)

    this.staticCanvas = sc
    this.layout = { W, H, ox, oy, dw, dh, scale }
    this.mapKey = `${map.key}|${map.factKey}|${W}x${H}`
    this.lastSig = ''
  }

  _resolveLeadPoint(map, actors, { leadPos, leadLoc, leadIds }) {
    if (leadPos && Number.isFinite(leadPos.tx) && Number.isFinite(leadPos.ty)) return leadPos
    if (leadLoc) {
      if (map.places?.[leadLoc]) return map.places[leadLoc]
      const dr = (map.doors || []).find((d) => d.to === leadLoc)
      if (dr) return dr
      const ex = (map.exits || []).find((e) => e.loc === leadLoc)
      if (ex) return ex
    }
    if (leadIds) {
      const set = leadIds instanceof Set ? leadIds : new Set(leadIds)
      const act = (actors || []).find((a) => a.visible && set.has(a.id))
      if (act) return act
      for (const [id, p] of Object.entries(map.places || {})) if (!p.hidden && set.has(id)) return p
      const dr = (map.doors || []).find((d) => set.has(d.to))
      if (dr) return dr
      const ex = (map.exits || []).find((e) => set.has(e.loc))
      if (ex) return ex
    }
    return null
  }

  render(now, opts = {}) {
    if (typeof document !== 'undefined' && document.hidden) return
    const { map, hero, actors, renderer, leadPos = null, leadLoc = null, leadIds = null } = opts
    if (!map || !hero) return

    const W = this.canvas.width, H = this.canvas.height
    const key = `${map.key}|${map.factKey}|${W}x${H}`
    if (this.mapKey !== key || !this.staticCanvas) this.bake(map)

    const leadPt = this._resolveLeadPoint(map, actors, { leadPos, leadLoc, leadIds })

    // 增量脏检查：位置/镜头/角色未变时把脉冲重绘降频到 ~12fps，大幅降低空闲 CPU
    let actorHash = 0
    const actList = actors || []
    for (let i = 0; i < actList.length; i++) {
      const a = actList[i]
      if (!a.visible || !a.isChar) continue
      actorHash = ((actorHash * 31) ^ (Math.round(a.tx * 4) * 97 + Math.round(a.ty * 4))) | 0
    }
    const camSig = renderer && !map.indoor
      ? `${Math.round(renderer.drawCamX)}:${Math.round(renderer.drawCamY)}:${renderer.zoom}`
      : 'in'
    const leadSig = leadPt ? `${Math.round(leadPt.tx * 4)},${Math.round(leadPt.ty * 4)}` : ''
    const sig = `${key}|${Math.round(hero.tx * 8)},${Math.round(hero.ty * 8)},${hero.dir}|${camSig}|${actorHash}|${leadSig}|${this.showLegend ? 1 : 0}`
    if (sig === this.lastSig && (now - this.lastRenderAt) < 82) return
    this.lastSig = sig
    this.lastRenderAt = now

    const ctx = this.ctx
    const { ox, oy, dw, dh, scale } = this.layout
    ctx.drawImage(this.staticCanvas, 0, 0)

    const mx = (tx) => ox + tx * scale
    const my = (ty) => oy + ty * scale

    // 场景内人物点
    for (let i = 0; i < actList.length; i++) {
      const a = actList[i]
      if (!a.visible || !a.isChar) continue
      const ax = Math.round(mx(a.tx)), ay = Math.round(my(a.ty))
      ctx.fillStyle = '#18181f'
      ctx.fillRect(ax - 2, ay - 2, 4, 4)
      ctx.fillStyle = '#efe4cc'
      ctx.fillRect(ax - 1, ay - 1, 2.5, 2.5)
    }

    // 线索/目标点脉冲金环
    if (leadPt) {
      const lx = mx(leadPt.tx), ly = my(leadPt.ty)
      const phase = (now * 0.0024) % 1
      ctx.strokeStyle = `rgba(246, 206, 98, ${(1 - phase) * 0.85})`
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.arc(lx, ly, 3 + phase * 6.5, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#ffd966'
      ctx.beginPath()
      ctx.arc(lx, ly, 2.4, 0, Math.PI * 2)
      ctx.fill()
    }

    // 当前主镜头视野白框
    if (renderer && !map.indoor && renderer.zoom) {
      const vx = renderer.drawCamX / TILE
      const vy = renderer.drawCamY / TILE
      const vw = (renderer.cssW / renderer.zoom) / TILE
      const vh = (renderer.cssH / renderer.zoom) / TILE
      ctx.strokeStyle = 'rgba(255, 245, 220, 0.42)'
      ctx.lineWidth = 1
      ctx.strokeRect(
        Math.max(ox, mx(vx)) + 0.5,
        Math.max(oy, my(vy)) + 0.5,
        Math.max(2, Math.min(dw, vw * scale) - 1),
        Math.max(2, Math.min(dh, vh * scale) - 1),
      )
    }

    // 主角亮红金点（轻微脉冲）
    const hx = mx(hero.tx), hy = my(hero.ty)
    const pulse = 2.8 + Math.sin(now * 0.0065) * 0.75
    ctx.fillStyle = 'rgba(255, 214, 102, 0.32)'
    ctx.beginPath(); ctx.arc(hx, hy, pulse + 2, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#e04f3a'
    ctx.beginPath(); ctx.arc(hx, hy, 2.9, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = '#fff2c2'; ctx.lineWidth = 1; ctx.stroke()

    // 可选极简图例浮层
    if (this.showLegend) {
      ctx.fillStyle = 'rgba(14, 15, 20, 0.82)'
      ctx.fillRect(4, H - 18, W - 8, 14)
      ctx.font = '10px "Microsoft YaHei", sans-serif'
      ctx.textAlign = 'left'
      ctx.fillStyle = '#e04f3a'; ctx.fillRect(8, H - 13, 5, 5)
      ctx.fillStyle = '#dfd7c6'; ctx.fillText('你', 16, H - 7.5)
      ctx.fillStyle = '#f2c864'; ctx.fillRect(34, H - 13, 5, 5)
      ctx.fillStyle = '#dfd7c6'; ctx.fillText('门', 42, H - 7.5)
      ctx.fillStyle = '#7ec4e2'; ctx.fillRect(60, H - 13, 5, 5)
      ctx.fillStyle = '#dfd7c6'; ctx.fillText('出口', 68, H - 7.5)
      ctx.fillStyle = '#ffd966'; ctx.fillRect(98, H - 13, 5, 5)
      ctx.fillStyle = '#dfd7c6'; ctx.fillText('风声', 106, H - 7.5)
    }
  }
}

// ============================================================================
// 2. 点击放大后的大地图界面（本区地图 + 全 52 区交互式区域世界路网）
// ============================================================================
export class BigMapController {
  constructor(dom, callbacks = {}) {
    ensureAtlasStyles()
    this.modal = dom.modal
    this.modeAreaBtn = dom.modeAreaBtn
    this.modeWorldBtn = dom.modeWorldBtn
    this.areaWrap = dom.areaWrap
    this.worldWrap = dom.worldWrap
    this.canvas = dom.canvas
    this.pinsLayer = dom.pinsLayer
    this.worldSvg = dom.worldSvg
    this.titleEl = dom.titleEl
    this.subEl = dom.subEl
    this.sideEl = dom.sideEl
    this.cb = callbacks

    this.mode = 'area'         // 'area' | 'world'
    this.worldScope = 'discovered' // 'discovered' | 'all'
    this.selectedPin = null
    this.selectedArea = null
    this.hoveredArea = null

    // 性能缓存：离屏底图 + SVG 结构键 + SVG 节点/边元素索引（避免悬停/平移重建 DOM）
    this._areaBake = null
    this._areaTransform = null
    this._worldStructSig = ''
    this._worldGraph = null
    this._nodeEls = new Map()
    this._edgeEls = []
    this._vb = { x: -460, y: -320, w: 920, h: 640 }
    this._drag = null
    this._worldToolbarReady = false

    this.modeAreaBtn.onclick = () => this.setMode('area')
    this.modeWorldBtn.onclick = () => this.setMode('world')
    this._bindCanvasClick()
    this._bindWorldPanZoom()
  }

  get isOpen() { return !this.modal.hidden }

  setMode(mode) {
    if (mode !== 'area' && mode !== 'world') return
    this.mode = mode
    this._worldStructSig = ''
    this.render()
  }

  setWorldScope(scope) {
    if (scope !== 'discovered' && scope !== 'all') return
    this.worldScope = scope
    this._worldStructSig = ''
    if (this.isOpen && this.mode === 'world') this.renderWorldNetwork(true)
  }

  open(ctxState, opts = {}) {
    this.ctxState = ctxState
    this.selectedPin = null
    this.selectedArea = null
    this.hoveredArea = null
    if (opts.mode === 'area' || opts.mode === 'world') this.mode = opts.mode
    if (opts.worldScope === 'discovered' || opts.worldScope === 'all') this.worldScope = opts.worldScope
    this._worldStructSig = ''
    this.modal.hidden = false
    this.render(true)
  }

  close() {
    this.modal.hidden = true
    this._drag = null
  }

  refresh(ctxState) {
    this.ctxState = ctxState
    if (this.isOpen) this.render(false)
  }

  // 点击本区地图空白处直接步行前往（仅限当前所在实景图且可走动时）
  _bindCanvasClick() {
    this.canvas.addEventListener('click', (e) => {
      if (this.mode !== 'area' || !this._areaTransform || !this.ctxState) return
      const st = this.ctxState
      if (st.screen?.mode !== 'walk' || st.ended || !this.cb.onWalkToTile) return
      const tr = this._areaTransform
      if (!tr.isLiveScene) return
      const rect = this.canvas.getBoundingClientRect()
      const cx = e.clientX - rect.left, cy = e.clientY - rect.top
      const tx = (cx - tr.ox) / tr.scale
      const ty = (cy - tr.oy) / tr.scale
      if (tx < 1 || ty < 1 || tx >= tr.W - 1 || ty >= tr.H - 1) return
      this.close()
      this.cb.onWalkToTile(tx, ty)
    })
  }

  // 世界路网 SVG 拖拽平移与滚轮缩放（仅修改 viewBox 属性，零 DOM 重建）
  _bindWorldPanZoom() {
    const svg = this.worldSvg
    svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.mode !== 'world') return
      this._drag = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        vbX: this._vb.x,
        vbY: this._vb.y,
        moved: false,
      }
    })
    window.addEventListener('pointermove', (e) => {
      if (!this._drag || !this.isOpen || this.mode !== 'world') return
      const dxPx = e.clientX - this._drag.startX
      const dyPx = e.clientY - this._drag.startY
      if (!this._drag.moved && Math.hypot(dxPx, dyPx) > 4) {
        this._drag.moved = true
        svg.classList.add('dragging')
      }
      if (!this._drag.moved) return
      const rect = svg.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const scaleX = this._vb.w / rect.width
      const scaleY = this._vb.h / rect.height
      this._vb.x = this._drag.vbX - dxPx * scaleX
      this._vb.y = this._drag.vbY - dyPx * scaleY
      this._applyViewBox()
    })
    window.addEventListener('pointerup', () => {
      if (!this._drag) return
      const wasDrag = this._drag.moved
      this._drag = null
      svg.classList.remove('dragging')
      if (wasDrag) this._suppressClickUntil = performance.now() + 80
    })
    svg.addEventListener('wheel', (e) => {
      if (this.mode !== 'world') return
      e.preventDefault()
      const factor = e.deltaY > 0 ? 1.14 : 0.88
      const rect = svg.getBoundingClientRect()
      const rx = rect.width ? (e.clientX - rect.left) / rect.width : 0.5
      const ry = rect.height ? (e.clientY - rect.top) / rect.height : 0.5
      this._zoomWorld(factor, rx, ry)
    }, { passive: false })
  }

  _applyViewBox() {
    const { x, y, w, h } = this._vb
    this.worldSvg.setAttribute('viewBox', `${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`)
  }

  _zoomWorld(factor, anchorRx = 0.5, anchorRy = 0.5) {
    const nextW = Math.max(360, Math.min(1850, this._vb.w * factor))
    const nextH = nextW * (640 / 920)
    const cx = this._vb.x + this._vb.w * anchorRx
    const cy = this._vb.y + this._vb.h * anchorRy
    this._vb = { x: cx - nextW * anchorRx, y: cy - nextH * anchorRy, w: nextW, h: nextH }
    this._applyViewBox()
  }

  _fitWorldView(points, focusPt = null) {
    const rect = this.worldWrap.getBoundingClientRect()
    const aspect = (rect.width && rect.height) ? (rect.width / rect.height) : (920 / 640)
    if (!points.length) {
      this._vb = { x: -460, y: -320, w: 920, h: 920 / aspect }
      this._applyViewBox()
      return
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const p of points) {
      if (p.x < minX) minX = p.x
      if (p.x > maxX) maxX = p.x
      if (p.y < minY) minY = p.y
      if (p.y > maxY) maxY = p.y
    }
    const padX = 145, padY = 95
    let w = Math.max(540, (maxX - minX) + padX * 2)
    let h = Math.max(380, (maxY - minY) + padY * 2)
    if (w / h < aspect) w = h * aspect
    else h = w / aspect
    const cx = focusPt && points.length <= 2 ? focusPt.x : (minX + maxX) / 2
    const cy = focusPt && points.length <= 2 ? focusPt.y : (minY + maxY) / 2
    this._vb = { x: cx - w / 2, y: cy - h / 2, w, h }
    this._applyViewBox()
  }

  _centerOnPoint(pt) {
    if (!pt) return
    const rect = this.worldWrap.getBoundingClientRect()
    const aspect = (rect.width && rect.height) ? (rect.width / rect.height) : (920 / 640)
    const w = Math.min(this._vb.w, 680)
    const h = w / aspect
    this._vb = { x: pt.x - w / 2, y: pt.y - h / 2, w, h }
    this._applyViewBox()
  }

  _ensureWorldToolbar() {
    if (this._worldToolbarReady) return
    this._worldToolbarReady = true

    const bar = document.createElement('div')
    bar.className = 'bm-world-toolbar'

    const scopeGrp = document.createElement('div')
    scopeGrp.className = 'bm-wt-group'
    this._btnScopeDisc = document.createElement('button')
    this._btnScopeDisc.type = 'button'; this._btnScopeDisc.className = 'bm-wt-btn on'
    this._btnScopeDisc.textContent = '探索视野'
    this._btnScopeDisc.onclick = () => this.setWorldScope('discovered')

    this._btnScopeAll = document.createElement('button')
    this._btnScopeAll.type = 'button'; this._btnScopeAll.className = 'bm-wt-btn'
    this._btnScopeAll.textContent = '全境路网'
    this._btnScopeAll.onclick = () => this.setWorldScope('all')
    scopeGrp.append(this._btnScopeDisc, this._btnScopeAll)

    const navGrp = document.createElement('div')
    navGrp.className = 'bm-wt-group'
    const mkBtn = (text, title, fn) => {
      const b = document.createElement('button')
      b.type = 'button'; b.className = 'bm-wt-btn'; b.textContent = text; b.title = title
      b.onclick = fn
      return b
    }
    navGrp.append(
      mkBtn('−', '缩小世界地图', () => this._zoomWorld(1.2)),
      mkBtn('+', '放大世界地图', () => this._zoomWorld(0.82)),
      mkBtn('居中', '定位到当前区域', () => {
        const cur = this._worldGraph?.nodes.get(this.ctxState?.areaName)
        if (cur) this._centerOnPoint(cur)
      }),
      mkBtn('全览', '适配全部可见区域', () => {
        if (this._worldGraph) this._fitWorldView([...this._worldGraph.visibleNodes.values()])
      }),
    )

    bar.append(scopeGrp, navGrp)
    this.worldWrap.appendChild(bar)

    const hint = document.createElement('div')
    hint.className = 'bm-world-hint'
    hint.textContent = '拖拽平移 · 滚轮缩放 · 悬停查看去处与人物 · 点击相邻可达区立即启程'
    this.worldWrap.appendChild(hint)
  }

  render(forceFit = false) {
    if (!this.ctxState) return
    const { areaName, curMap, meta } = this.ctxState
    this.modeAreaBtn.classList.toggle('on', this.mode === 'area')
    this.modeWorldBtn.classList.toggle('on', this.mode === 'world')
    this.areaWrap.hidden = this.mode !== 'area'
    this.worldWrap.hidden = this.mode !== 'world'

    const regName = meta?.areas?.[areaName]?.regionName
    if (this.mode === 'area') {
      this.titleEl.textContent = regName && regName !== areaName
        ? `${areaName} · 区域地图（${regName}）`
        : `${areaName} · 区域地图`
      this.subEl.textContent = curMap?.indoor
        ? '当前在室内，点击地标、门或出口即可前往，或切换到「世界路网」纵览各片区'
        : '点击地图上的地点、建筑门、跨区路牌或空地即可步行前往'
      this.renderAreaMap()
    } else {
      this.titleEl.textContent = `世界路网 · 所在：${areaName}`
      this.subEl.textContent = this.worldScope === 'all'
        ? '全境八片区 52 处地域总览（支持拖拽缩放；点击与当前相通的区域直接启程）'
        : '展示已踏足及相邻可达的世界地域，可切换「全境路网」查看完整地理格局'
      this.renderWorldNetwork(forceFit)
    }
  }

  _collectLeadSets(st) {
    const leadAreas = new Set(st.leadAreas || [])
    const leadLocs = new Set(st.leadLocs || [])
    const leadIds = new Set(st.leadIds || [])
    const stageId = st.screen?.position?.stage?.id
    const stageMeta = stageId && st.meta?.stageById?.[stageId]
    if (stageMeta) {
      for (const a of (stageMeta.focusAreas || [])) leadAreas.add(a)
      for (const id of (stageMeta.about || [])) {
        leadIds.add(id)
        if (id.startsWith('loc:')) leadLocs.add(id)
      }
    }
    return { leadAreas, leadLocs, leadIds }
  }

  // ---- 视图 1：本区大地图（支持全部 52 个区域含纯室内区域 + 非重叠标点 + 点击直行）----
  renderAreaMap() {
    const st = this.ctxState
    const { areaName, currentLoc, curMap, worldMap, view, walkChoices, meta, customVals, nm, placeName, known } = st
    const facts = new Set(view.facts || [])
    const { leadLocs, leadIds } = this._collectLeadSets(st)
    const visitedSet = st.visitedLocs instanceof Set ? st.visitedLocs : null

    // 选择最合适的本区底图：柳渡用三区全景、官道用室外图、有室外的区域切室外全景、纯室内区域直绘室内图
    let overviewMap = curMap
    if (areaName === '柳渡') {
      overviewMap = buildLiuduOverview(facts)
    } else if (areaName === '灰水官道') {
      overviewMap = buildTutorialMap('tut:road')
    } else if (curMap?.indoor) {
      const areaMeta = meta?.areas?.[areaName]
      const outdoorId = areaMeta?.outdoorPlaces?.[0]
        || (worldMap?.places || []).find((p) => p.area === areaName && !isIndoorPlace(p.id, p.name))?.id
      if (outdoorId && outdoorId !== currentLoc) {
        try {
          overviewMap = buildSceneMap(outdoorId, worldMap, meta?.names || {}, facts)
        } catch {
          overviewMap = curMap
        }
      }
    }
    if (!overviewMap) return

    const wrapRect = this.areaWrap.getBoundingClientRect()
    const cw = Math.max(460, Math.floor(wrapRect.width || 640))
    const ch = Math.max(320, Math.floor(wrapRect.height || 440))
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const pad = 28
    const scale = Math.min((cw - pad * 2) / overviewMap.W, (ch - pad * 2) / overviewMap.H)
    const dw = overviewMap.W * scale, dh = overviewMap.H * scale
    const ox = (cw - dw) / 2, oy = (ch - dh) / 2

    const isLiveScene = overviewMap.key === curMap?.key
    this._areaTransform = { ox, oy, scale, W: overviewMap.W, H: overviewMap.H, isLiveScene }

    // 1. 离屏缓存静态像素底图（同地图同尺寸直接复用）
    const bakeKey = `${overviewMap.key}|${overviewMap.factKey}|${cw}x${ch}|${dpr}`
    if (!this._areaBake || this._areaBake.key !== bakeKey) {
      const bakeCanvas = document.createElement('canvas')
      bakeCanvas.width = Math.floor(cw * dpr)
      bakeCanvas.height = Math.floor(ch * dpr)
      const bg = bakeCanvas.getContext('2d')
      bg.setTransform(dpr, 0, 0, dpr, 0, 0)
      bg.fillStyle = '#12141a'
      bg.fillRect(0, 0, cw, ch)

      const tiny = document.createElement('canvas')
      tiny.width = overviewMap.W; tiny.height = overviewMap.H
      const tg = tiny.getContext('2d')
      for (let y = 0; y < overviewMap.H; y++) {
        for (let x = 0; x < overviewMap.W; x++) {
          tg.fillStyle = getTileMiniColor(overviewMap.tiles[y * overviewMap.W + x])
          tg.fillRect(x, y, 1, 1)
        }
      }
      bg.imageSmoothingEnabled = false
      bg.drawImage(tiny, ox, oy, dw, dh)

      bg.strokeStyle = 'rgba(230, 210, 170, 0.16)'
      bg.lineWidth = 1
      bg.strokeRect(ox + 0.5, oy + 0.5, dw - 1, dh - 1)

      for (const b of overviewMap.buildings || []) {
        const sp = BUILDINGS[b.kind]
        const bw = (sp ? sp.width / TILE : 4) * scale
        const bh = (sp ? sp.height / TILE * 0.72 : 3) * scale
        const bx = ox + b.tx * scale - bw / 2
        const by = oy + b.ty * scale - bh
        bg.fillStyle = getBuildingMiniColor(b.kind)
        bg.fillRect(bx, by, bw, bh)
        bg.strokeStyle = '#1d1a1f'; bg.lineWidth = 1.5; bg.strokeRect(bx, by, bw, bh)
      }

      if (overviewMap.key === 'overview:柳渡') {
        bg.save()
        bg.strokeStyle = 'rgba(230, 184, 92, 0.26)'
        bg.lineWidth = 1.5
        bg.setLineDash([5, 5])
        bg.beginPath()
        bg.moveTo(ox + 2 * scale, oy + 18.6 * scale); bg.lineTo(ox + 28 * scale, oy + 18.6 * scale)
        bg.moveTo(ox + 30.8 * scale, oy + 2 * scale); bg.lineTo(ox + 30.8 * scale, oy + 30 * scale)
        bg.stroke()
        bg.setLineDash([])
        bg.font = '700 11px "Microsoft YaHei", sans-serif'
        bg.fillStyle = 'rgba(240, 214, 146, 0.68)'
        bg.fillText('① 西口南街', ox + 3 * scale, oy + 29.4 * scale)
        bg.fillText('② 镇中北街', ox + 3 * scale, oy + 3.8 * scale)
        bg.fillText('③ 灰水河渡口', ox + 34.4 * scale, oy + 3.8 * scale)
        bg.restore()
      }

      this._areaBake = { key: bakeKey, canvas: bakeCanvas }
    }

    if (this.canvas.width !== Math.floor(cw * dpr) || this.canvas.height !== Math.floor(ch * dpr)) {
      this.canvas.width = Math.floor(cw * dpr)
      this.canvas.height = Math.floor(ch * dpr)
    }
    const ctx = this.canvas.getContext('2d')
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(this._areaBake.canvas, 0, 0)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    // 2. 收集本区可交互标点（地点、室内门、跨区出口、纯室内区的连通门）
    const goes = new Map(walkChoices.filter((c) => c.kind === 'go').map((c) => [c.id.slice(3), c]))
    const canWalk = st.screen?.mode === 'walk' && !st.ended
    const peopleAt = (locId) => Object.entries(view.places || {})
      .filter(([id, at]) => {
        if (!id.startsWith('char:') || view.holders?.[id]) return false
        const dispLoc = st.displayLocOf ? st.displayLocOf(id, at) : at
        if (dispLoc !== locId) return false
        if (st.isActorPacedIn && !st.isActorPacedIn(id)) return false
        return st.holds(meta?.shown?.[id], view, customVals)
      })
      .map(([id]) => ({ id, name: nm(id) }))

    const allPins = []
    const coveredLocs = new Set()

    for (const [locId, P] of Object.entries(overviewMap.places || {})) {
      if (P.hidden) continue
      coveredLocs.add(locId)
      const people = peopleAt(locId)
      const hasLead = leadLocs.has(locId) || people.some((p) => leadIds.has(p.id))
      allPins.push({
        kind: 'place', locId, name: P.name, indoor: Boolean(overviewMap.indoor),
        ax: ox + P.tx * scale, ay: oy + P.ty * scale,
        x: ox + P.tx * scale, y: oy + P.ty * scale,
        isHere: locId === currentLoc,
        visited: locId === currentLoc || (visitedSet ? visitedSet.has(locId) : known(locId)),
        hasLead,
        canGo: canWalk && goes.has(locId) && !goes.get(locId).disabled,
        people,
        choice: goes.get(locId),
      })
    }

    for (const dr of overviewMap.doors || []) {
      const locId = dr.to
      // 室外总览跳过回室外的退门；纯室内图保留所有出口门，确保室内房间能看出路！
      if (dr.exitIndoor && !overviewMap.indoor) continue
      coveredLocs.add(locId)
      const destArea = st.areaOf(locId)
      const isCrossArea = destArea && destArea !== areaName
      const pName = placeName(locId)
      const people = peopleAt(locId)
      const hasLead = leadLocs.has(locId) || people.some((p) => leadIds.has(p.id))
      allPins.push({
        kind: dr.exitIndoor ? 'exit' : 'door',
        locId,
        name: dr.exitIndoor ? `▸ ${dr.label || pName}` : pName,
        indoor: !dr.exitIndoor,
        door: dr,
        exit: dr.exitIndoor ? { loc: locId, tx: dr.tx, ty: dr.ty, label: dr.label || pName, dir: 'out' } : null,
        ax: ox + dr.tx * scale, ay: oy + dr.ty * scale,
        x: ox + dr.tx * scale, y: oy + (dr.exitIndoor ? dr.ty : (dr.ty - 1.35)) * scale,
        isHere: locId === currentLoc,
        visited: locId === currentLoc || (visitedSet ? visitedSet.has(locId) : known(locId)),
        hasLead,
        canGo: canWalk && ((goes.has(locId) && !goes.get(locId).disabled) || Boolean(dr.exitIndoor)),
        people,
        choice: goes.get(locId),
        desc: dr.exitIndoor
          ? (isCrossArea ? `离开此处，通往 ${destArea}` : `出门回到 ${pName}`)
          : undefined,
      })
    }

    for (const ex of overviewMap.exits || []) {
      const direct = goes.get(ex.loc)
      const via = goes.get(ex.from || 'loc:liudu_gate')
      const destKnown = known(ex.loc)
      const destArea = st.areaOf(ex.loc)
      const hasLead = leadLocs.has(ex.loc) || (destArea && this._collectLeadSets(st).leadAreas.has(destArea))
      allPins.push({
        kind: 'exit', locId: ex.loc, exit: ex,
        name: destKnown ? `▸ ${placeName(ex.loc)}` : `▸ ${ex.label}`,
        indoor: false,
        ax: ox + ex.tx * scale, ay: oy + ex.ty * scale,
        x: ox + ex.tx * scale, y: oy + ex.ty * scale,
        isHere: false,
        visited: destKnown,
        hasLead,
        canGo: canWalk && Boolean((direct && !direct.disabled) || (via && !via.disabled) || (ex.loc === 'enter_liudu')),
        people: [],
        desc: `通往 ${destArea}（${DIR_CN[ex.dir] ?? ex.dir}${ex.how === 'action' ? ' · 需办法' : ''}）`,
      })
    }

    // 轻量级标点防重叠斥力（保证 5+ 地点的大区域标点清爽不叠字）
    for (let it = 0; it < 26; it++) {
      for (let i = 0; i < allPins.length; i++) {
        for (let j = i + 1; j < allPins.length; j++) {
          const a = allPins[i], b = allPins[j]
          const minDx = Math.min(130, (a.name.length + b.name.length) * 5.2 + 34)
          const minDy = 30
          const dx = b.x - a.x, dy = b.y - a.y
          if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
            const pushY = (minDy - Math.abs(dy)) * 0.42
            const sy = dy >= 0 ? 1 : -1
            a.y -= sy * pushY; b.y += sy * pushY
            if (Math.abs(dx) < minDx * 0.4) {
              const sx = dx >= 0 ? 1 : -1
              a.x -= sx * 4; b.x += sx * 4
            }
          }
        }
      }
      for (const p of allPins) {
        p.x = Math.max(54, Math.min(cw - 54, p.x))
        p.y = Math.max(20, Math.min(ch - 20, p.y))
      }
    }

    // 绘制被推开的标点引导线 + 线索金环 + 实景 NPC 圆点
    for (const pin of allPins) {
      if (Math.hypot(pin.x - pin.ax, pin.y - pin.ay) > 12) {
        ctx.strokeStyle = 'rgba(230, 198, 120, 0.36)'
        ctx.lineWidth = 1.2
        ctx.beginPath(); ctx.moveTo(pin.ax, pin.ay); ctx.lineTo(pin.x, pin.y); ctx.stroke()
        ctx.fillStyle = pin.kind === 'exit' ? '#7ec4e2' : '#f2c864'
        ctx.beginPath(); ctx.arc(pin.ax, pin.ay, 2.8, 0, Math.PI * 2); ctx.fill()
      }
      if (pin.hasLead && !pin.isHere) {
        ctx.strokeStyle = 'rgba(246, 206, 98, 0.72)'
        ctx.lineWidth = 2
        ctx.beginPath(); ctx.arc(pin.ax, pin.ay, 11, 0, Math.PI * 2); ctx.stroke()
      }
    }

    // 实景内人物微点
    if (isLiveScene && st.actors?.length) {
      for (const a of st.actors) {
        if (!a.visible || !a.isChar) continue
        const ax = ox + a.tx * scale, ay = oy + a.ty * scale
        ctx.fillStyle = '#181922'
        ctx.beginPath(); ctx.arc(ax, ay, 4.2, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = leadIds.has(a.id) ? '#ffd966' : '#efe4cc'
        ctx.beginPath(); ctx.arc(ax, ay, 2.8, 0, Math.PI * 2); ctx.fill()
      }
    }

    // 玩家红金位置标
    let heroX = st.hero.tx, heroY = st.hero.ty
    if (curMap?.indoor && !overviewMap.indoor) {
      const dr = overviewMap.doors?.find((d) => d.to === currentLoc)
      if (dr) { heroX = dr.tx; heroY = dr.ty - 0.8 }
    } else if (overviewMap.zoneHeroPos && curMap?.zone) {
      const zp = overviewMap.zoneHeroPos(curMap.zone, st.hero)
      heroX = zp.tx; heroY = zp.ty
    }
    const hx = ox + heroX * scale, hy = oy + heroY * scale
    ctx.fillStyle = 'rgba(255, 214, 102, 0.35)'
    ctx.beginPath(); ctx.arc(hx, hy, 12, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#e04f3a'
    ctx.beginPath(); ctx.arc(hx, hy, 5.8, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = '#fff4c8'; ctx.lineWidth = 2; ctx.stroke()

    // 3. 挂载可交互标点按钮
    this.pinsLayer.textContent = ''
    for (const pin of allPins) {
      const b = document.createElement('button')
      b.className = `map-pin ${pin.kind}${pin.isHere ? ' here' : ''}${pin.canGo ? ' can' : ''}${pin.hasLead ? ' lead' : ''}${!pin.visited ? ' unvisited' : ''}`
      b.style.left = `${pin.x}px`
      b.style.top = `${pin.y}px`
      const lbl = (pin.indoor && pin.kind === 'door' ? '🚪 ' : '') + pin.name
      b.innerHTML = `${pin.hasLead ? '<span class="pin-lead-star">✦</span>' : ''}<span class="pin-name"></span>${pin.people.length ? `<span class="pin-cnt">${pin.people.length}</span>` : ''}`
      b.querySelector('.pin-name').textContent = lbl
      b.onmouseenter = () => { this.selectedPin = pin; this.renderAreaInspector(pin, st, allPins) }
      b.onclick = () => {
        if (pin.isHere || !pin.canGo) {
          this.selectedPin = pin
          this.renderAreaInspector(pin, st, allPins)
          return
        }
        if (pin.door?.exitIndoor) {
          this.close()
          this.cb.onExitIndoor?.(pin.door)
          return
        }
        this.close()
        this.cb.onNavigatePin?.(pin)
      }
      this.pinsLayer.appendChild(b)
    }

    const activePin = this.selectedPin || allPins.find((p) => p.isHere) || allPins[0]
    this.renderAreaInspector(activePin, st, allPins)
  }

  renderAreaInspector(pin, st, allPins = []) {
    const box = this.sideEl
    box.textContent = ''
    const { areaName, currentLoc, meta, walkChoices, placeName } = st
    const areaMeta = meta?.areas?.[areaName]
    const regObj = meta?.regions?.find((r) => r.id === areaMeta?.region)

    if (regObj) {
      const pill = document.createElement('div')
      pill.className = 'bm-reg-pill'
      pill.style.background = `${regObj.color}26`
      pill.style.borderColor = `${regObj.color}88`
      pill.style.color = regObj.accent || '#f0e2c0'
      pill.textContent = `${regObj.name}${areaMeta?.biome ? ` · ${BIOME_CN[areaMeta.biome] || areaMeta.biome}` : ''}`
      box.appendChild(pill)
    }

    if (pin) {
      const head = document.createElement('div'); head.className = 'bm-sec'
      const tag = pin.kind === 'exit' ? '通往别处' : pin.indoor ? '室内建筑' : '室外地点'
      head.innerHTML = `<div class="bm-tag">${tag}${pin.isHere ? ' · 当前位置' : ''}${pin.hasLead ? ' · ✦ 风声相关' : ''}</div><h3 class="bm-name"></h3>`
      head.querySelector('.bm-name').textContent = pin.name.replace(/^▸\s*/, '')
      if (pin.desc) {
        const p = document.createElement('p'); p.className = 'bm-desc'; p.textContent = pin.desc
        head.appendChild(p)
      }
      box.appendChild(head)

      if (pin.people?.length) {
        const pSec = document.createElement('div'); pSec.className = 'bm-sec'
        const h = document.createElement('div'); h.className = 'bm-sec-title'; h.textContent = '在场人物（点击去找他）'
        pSec.appendChild(h)
        const list = document.createElement('div'); list.className = 'bm-people'
        for (const ch of pin.people) {
          const cb = document.createElement('button'); cb.className = 'near-chip'
          const img = document.createElement('img'); img.src = portraitDataUrl(ch.id); img.alt = ''
          cb.appendChild(img)
          const s = document.createElement('span'); s.textContent = ch.name
          cb.appendChild(s)
          cb.onclick = () => { this.close(); this.cb.onNavigateActor?.(ch.id, pin.locId) }
          list.appendChild(cb)
        }
        pSec.appendChild(list)
        box.appendChild(pSec)
      }

      if (!pin.isHere && pin.canGo) {
        const goBtn = document.createElement('button')
        goBtn.className = 'opt-btn primary'
        goBtn.textContent = pin.door?.exitIndoor
          ? pin.name.replace(/^▸\s*/, '')
          : pin.kind === 'exit'
            ? `启程前往 · ${pin.name.replace(/^▸\s*/, '')}`
            : pin.indoor ? `推门进入 · ${pin.name}` : `步行前往 · ${pin.name}`
        goBtn.onclick = () => {
          this.close()
          if (pin.door?.exitIndoor) this.cb.onExitIndoor?.(pin.door)
          else this.cb.onNavigatePin?.(pin)
        }
        box.appendChild(goBtn)
      } else if (pin.isHere && st.curMap?.indoor) {
        const outDr = st.curMap.doors?.find((d) => d.exitIndoor) || st.curMap.doors?.[0]
        if (outDr) {
          const outBtn = document.createElement('button')
          outBtn.className = 'opt-btn'
          outBtn.textContent = outDr.label || '出门回到街上'
          outBtn.onclick = () => { this.close(); this.cb.onExitIndoor?.(outDr) }
          box.appendChild(outBtn)
        }
      }
    }

    // 列出同区其他尚未显示为标点的室内/同区地点（如大教堂钟楼/地窖、城堡顶层等）
    const pinLocSet = new Set(allPins.map((p) => p.locId))
    const siblingLocs = (areaMeta?.places || []).filter((id) => !pinLocSet.has(id))
    if (siblingLocs.length) {
      const goes = new Map(walkChoices.filter((c) => c.kind === 'go').map((c) => [c.id.slice(3), c]))
      const canWalk = st.screen?.mode === 'walk' && !st.ended
      const sec = document.createElement('div'); sec.className = 'bm-sec'
      const title = document.createElement('div'); title.className = 'bm-sec-title'; title.textContent = `${areaName} · 其他去处`
      sec.appendChild(title)
      const list = document.createElement('div'); list.className = 'bm-place-list'
      for (const locId of siblingLocs) {
        const c = goes.get(locId)
        const reachable = canWalk && c && !c.disabled
        const row = document.createElement('button')
        row.type = 'button'
        row.className = `bm-place-item btn${locId === currentLoc ? ' here' : ''}`
        const isIn = meta?.places?.[locId]?.indoor
        row.innerHTML = `<span>${isIn ? '🚪 ' : ''}${placeName(locId)}</span><span class="bm-place-tag">${locId === currentLoc ? '当前' : reachable ? '前往 ▸' : '未直达'}</span>`
        if (reachable) {
          row.onclick = () => {
            this.close()
            this.cb.onNavigatePin?.({ kind: isIn ? 'door' : 'place', locId, name: placeName(locId), indoor: Boolean(isIn), choice: c, canGo: true })
          }
        } else {
          row.disabled = true
        }
        list.appendChild(row)
      }
      sec.appendChild(list)
      box.appendChild(sec)
    }

    const leg = document.createElement('div'); leg.className = 'bm-legend'
    leg.innerHTML = '<span><i class="dot-hero"></i>你</span><span><i class="dot-door"></i>门</span><span><i class="dot-exit"></i>出口</span><span><i class="dot-lead"></i>风声</span>'
    box.appendChild(leg)
  }

  // ---- 视图 2：交互式 52 区 8 片区世界路网总览 ----
  _buildWorldGraph(st) {
    const { areaName, worldMap, walkChoices, meta, known, areaOf } = st
    const goes = new Map(walkChoices.filter((c) => c.kind === 'go').map((c) => [c.id.slice(3), c]))
    const canWalk = st.screen?.mode === 'walk' && !st.ended
    const visitedLocs = st.visitedLocs instanceof Set ? st.visitedLocs : new Set()
    const { leadAreas } = this._collectLeadSets(st)

    const regionsList = meta?.regions?.length ? meta.regions : FALLBACK_REGIONS
    const regionById = new Map(regionsList.map((r) => [r.id, r]))

    // 整理全部区域节点
    const nodes = new Map()
    const adj = new Map() // areaId -> Map<neighborAreaId, way>
    const ensureAdj = (a) => { if (!adj.has(a)) adj.set(a, new Map()); return adj.get(a) }

    const metaAreas = meta?.areas || {}
    const allAreaIds = new Set([
      ...(meta?.areaOrder || Object.keys(metaAreas)),
      ...((worldMap?.places || []).map((p) => p.area)),
    ])
    if (areaName === '灰水官道') allAreaIds.add('灰水官道')

    let fbIdx = 0
    for (const aId of allAreaIds) {
      if (!aId) continue
      const ma = metaAreas[aId]
      const fb = FALLBACK_AREA_POS[aId]
      let pos
      if (aId === '灰水官道') pos = { x: -475, y: 315 }
      else if (ma?.pos) pos = { x: ma.pos.x, y: ma.pos.y }
      else if (fb) pos = { x: fb.x, y: fb.y }
      else pos = { x: -240 + (fbIdx % 5) * 140, y: 540 + Math.floor(fbIdx++ / 5) * 70 }

      const regId = aId === '灰水官道' ? 'liudu' : (ma?.region || fb?.region || 'liudu')
      const places = aId === '灰水官道'
        ? ['tut:road', 'tut:shelter']
        : (ma?.places || (worldMap?.places || []).filter((p) => p.area === aId).map((p) => p.id))

      const isVisited = aId === areaName || places.some((pid) => visitedLocs.has(pid) || known(pid))
      nodes.set(aId, {
        id: aId,
        name: aId,
        region: regId,
        regionObj: regionById.get(regId) || FALLBACK_REGIONS[0],
        biome: ma?.biome || (aId === '灰水官道' ? 'road' : 'road'),
        landmark: Boolean(ma?.landmark || fb?.landmark),
        indoor: Boolean(ma?.indoor),
        places,
        characters: ma?.characters || [],
        x: pos.x,
        y: pos.y,
        isHere: aId === areaName,
        isVisited,
        hasLead: leadAreas.has(aId),
        directWay: null,
        directReachable: false,
        adjacentFromHere: false,
      })
      ensureAdj(aId)
    }

    // 收集跨区边（优先保留步行边）
    const addEdge = (fromA, toA, way) => {
      if (!fromA || !toA || fromA === toA || !nodes.has(fromA) || !nodes.has(toA)) return
      const m = ensureAdj(fromA)
      const prev = m.get(toA)
      if (!prev || (prev.how === 'action' && way.how !== 'action')) m.set(toA, way)
    }

    if (areaName === '灰水官道') {
      addEdge('灰水官道', '柳渡', { from: 'tut:road', to: 'enter_liudu', dir: 'east', how: 'walk', length: 1, label: '踏入柳渡村' })
    }
    for (const w of (worldMap?.ways || [])) {
      const a1 = areaOf(w.from), a2 = areaOf(w.to)
      if (a1 && a2 && a1 !== a2) addEdge(a1, a2, w)
    }
    for (const [aId, ma] of Object.entries(metaAreas)) {
      for (const nb of (ma.neighbors || [])) {
        addEdge(aId, nb.areaId, nb)
      }
    }

    // 标记从当前区域一步相邻与可达的去处
    const hereAdj = adj.get(areaName) || new Map()
    for (const [nbId, w] of hereAdj.entries()) {
      const node = nodes.get(nbId)
      if (!node) continue
      node.adjacentFromHere = true
      node.directWay = w
      if (areaName === '灰水官道' && nbId === '柳渡') {
        node.directReachable = canWalk
      } else {
        const direct = goes.get(w.to), via = goes.get(w.from)
        node.directReachable = canWalk && Boolean((direct && !direct.disabled) || (via && !via.disabled))
      }
    }

    // 确定视野内可见节点：探索视野（已去过 + 1 跳相邻）vs 全境路网（全部 52 区）
    const visibleSet = new Set()
    if (areaName === '灰水官道' && this.worldScope === 'discovered') {
      visibleSet.add('灰水官道')
      visibleSet.add('柳渡')
    } else if (this.worldScope === 'all') {
      for (const id of nodes.keys()) {
        if (id !== '灰水官道' || areaName === '灰水官道') visibleSet.add(id)
      }
    } else {
      for (const n of nodes.values()) {
        if (n.isVisited) {
          visibleSet.add(n.id)
          for (const nbId of (adj.get(n.id)?.keys() || [])) visibleSet.add(nbId)
        }
      }
      visibleSet.add(areaName)
    }

    const visibleNodes = new Map()
    for (const id of visibleSet) {
      const n = nodes.get(id)
      if (n) visibleNodes.set(id, n)
    }

    // 构建无向绘制边列表（避免双向重复画两条重线）
    const edgeMap = new Map()
    for (const [fromA, m] of adj.entries()) {
      if (!visibleNodes.has(fromA)) continue
      for (const [toA, w] of m.entries()) {
        if (!visibleNodes.has(toA)) continue
        const pairKey = fromA < toA ? `${fromA}|${toA}` : `${toA}|${fromA}`
        const existing = edgeMap.get(pairKey)
        if (!existing) {
          edgeMap.set(pairKey, {
            key: pairKey,
            a: fromA,
            b: toA,
            how: w.how || 'walk',
            length: w.length ?? 1,
            frontier: !visibleNodes.get(fromA).isVisited || !visibleNodes.get(toA).isVisited,
          })
        } else if (existing.how === 'action' && w.how !== 'action') {
          existing.how = 'walk'
        }
      }
    }

    return { nodes, visibleNodes, adj, edges: [...edgeMap.values()], regionsList, regionById }
  }

  // BFS 计算从当前区域到目标区域的最短路径（仅返回区域链，不输出任何步数数字）
  _findAreaRoute(graph, startId, targetId) {
    if (!graph || !startId || !targetId || startId === targetId) return []
    const prev = new Map([[startId, null]])
    const q = [startId]
    while (q.length) {
      const cur = q.shift()
      if (cur === targetId) break
      const m = graph.adj.get(cur)
      if (!m) continue
      for (const nb of m.keys()) {
        if (!prev.has(nb)) {
          prev.set(nb, cur)
          q.push(nb)
        }
      }
    }
    if (!prev.has(targetId)) return []
    const chain = []
    for (let c = targetId; c != null; c = prev.get(c)) chain.unshift(c)
    return chain
  }

  renderWorldNetwork(forceFit = false) {
    const st = this.ctxState
    if (!st) return
    this._ensureWorldToolbar()
    this._btnScopeDisc?.classList.toggle('on', this.worldScope === 'discovered')
    this._btnScopeAll?.classList.toggle('on', this.worldScope === 'all')

    const graph = this._buildWorldGraph(st)
    this._worldGraph = graph

    // 构造结构签名：若区域拓扑/状态未变化，跳过整棵 SVG 重建（性能优先）
    const visSig = [...graph.visibleNodes.values()]
      .map((n) => `${n.id}:${n.isHere ? 1 : 0}${n.isVisited ? 1 : 0}${n.directReachable ? 1 : 0}${n.hasLead ? 1 : 0}`)
      .sort().join(',')
    const structSig = `${st.areaName}|${this.worldScope}|${visSig}`
    const needRebuild = structSig !== this._worldStructSig

    if (needRebuild) {
      this._worldStructSig = structSig
      this._rebuildWorldSvg(graph, st)
      if (forceFit) this._fitWorldView([...graph.visibleNodes.values()], graph.visibleNodes.get(st.areaName))
    }

    const activeId = (this.hoveredArea && graph.visibleNodes.has(this.hoveredArea))
      ? this.hoveredArea
      : (this.selectedArea && graph.visibleNodes.has(this.selectedArea))
        ? this.selectedArea
        : st.areaName
    this._updateWorldHighlights(activeId)
    this.renderWorldInspector(activeId, st, graph)
  }

  _rebuildWorldSvg(graph, st) {
    const svg = this.worldSvg
    svg.textContent = ''
    this._nodeEls.clear()
    this._edgeEls = []

    const NS = 'http://www.w3.org/2000/svg'
    const mk = (tag, attrs, text) => {
      const e = document.createElementNS(NS, tag)
      for (const k in attrs) e.setAttribute(k, attrs[k])
      if (text != null) e.textContent = text
      return e
    }

    const layerBg = mk('g', { class: 'wm-layer-bg' })
    const layerHulls = mk('g', { class: 'wm-layer-hulls' })
    const layerEdges = mk('g', { class: 'wm-layer-edges' })
    const layerNodes = mk('g', { class: 'wm-layer-nodes' })

    // 背景点击取消选中锁定
    svg.onclick = (e) => {
      if (e.target === svg && performance.now() > (this._suppressClickUntil || 0)) {
        this.selectedArea = null
        this._updateWorldHighlights(st.areaName)
        this.renderWorldInspector(st.areaName, st, graph)
      }
    }

    // 1. 灰水河装饰水脉（当柳渡或河东在视野中时绘制，一目了然东西渡河地理格局）
    if (graph.visibleNodes.has('柳渡') || graph.visibleNodes.has('河东') || graph.visibleNodes.has('静湖')) {
      const riverPath = 'M -215 160 C -200 245, -210 305, -190 365 C -170 420, -40 435, 130 445 C 280 452, 420 450, 560 445'
      layerBg.appendChild(mk('path', { d: riverPath, class: 'wm-river' }))
      layerBg.appendChild(mk('path', { d: riverPath, class: 'wm-river-core' }))
      layerBg.appendChild(mk('text', {
        x: -206, y: 274, 'text-anchor': 'middle',
        fill: 'rgba(126, 178, 198, 0.45)', 'font-size': '10.5', 'font-weight': '700',
      }, '灰水河'))
    }

    // 2. 片区地理区块底板（仅对视野中出现的片区渲染）
    const byReg = new Map()
    for (const n of graph.visibleNodes.values()) {
      if (!byReg.has(n.region)) byReg.set(n.region, [])
      byReg.get(n.region).push(n)
    }
    for (const reg of graph.regionsList) {
      const list = byReg.get(reg.id)
      if (!list || !list.length) continue
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
      for (const n of list) {
        const hw = this._nodeWidth(n) / 2
        if (n.x - hw < minX) minX = n.x - hw
        if (n.x + hw > maxX) maxX = n.x + hw
        if (n.y - 18 < minY) minY = n.y - 18
        if (n.y + 18 > maxY) maxY = n.y + 18
      }
      const padX = 24, padTop = 30, padBot = 18
      layerHulls.appendChild(mk('rect', {
        x: minX - padX, y: minY - padTop,
        width: (maxX - minX) + padX * 2,
        height: (maxY - minY) + padTop + padBot,
        rx: 14,
        fill: reg.color,
        stroke: reg.color,
        class: 'wm-hull',
      }))
      layerHulls.appendChild(mk('text', {
        x: minX - padX + 12,
        y: minY - padTop + 17,
        fill: reg.accent || reg.color,
        class: 'wm-hull-label',
      }, reg.name))
    }

    // 3. 区域连线
    for (const edge of graph.edges) {
      const na = graph.visibleNodes.get(edge.a)
      const nb = graph.visibleNodes.get(edge.b)
      if (!na || !nb) continue
      const cls = `wm-edge${edge.how === 'action' ? ' act' : ''}${edge.frontier ? ' frontier' : ''}`
      const line = mk('line', { x1: na.x, y1: na.y, x2: nb.x, y2: nb.y, class: cls })
      layerEdges.appendChild(line)
      this._edgeEls.push({ edge, el: line })
    }

    // 4. 区域节点胶囊（清晰无重叠）
    const H = 32
    for (const node of graph.visibleNodes.values()) {
      const wd = this._nodeWidth(node)
      const cls = [
        'wm-node',
        node.isHere ? 'here' : '',
        node.directReachable ? 'can' : '',
        node.isVisited ? 'visited' : 'unknown',
        node.landmark ? 'landmark' : '',
      ].filter(Boolean).join(' ')

      const g = mk('g', { class: cls, 'data-area': node.id })

      // 当前区域外发光圈
      if (node.isHere) {
        g.appendChild(mk('rect', {
          x: node.x - wd / 2 - 4, y: node.y - H / 2 - 4,
          width: wd + 8, height: H + 8, rx: 9,
          class: 'wm-here-ring',
        }))
      }
      // 主线风声聚焦区域描边
      if (node.hasLead && !node.isHere) {
        g.appendChild(mk('rect', {
          x: node.x - wd / 2 - 3, y: node.y - H / 2 - 3,
          width: wd + 6, height: H + 6, rx: 8,
          class: 'wm-lead-ring',
        }))
      }

      g.appendChild(mk('rect', { x: node.x - wd / 2, y: node.y - H / 2, width: wd, height: H, rx: 7 }))

      // 区域小标点：当前红金点 / 相邻可达青点 / 未知小问号
      const labelText = node.directReachable ? `▸ ${node.name}` : node.name
      g.appendChild(mk('text', { x: node.x, y: node.y + 4.5, 'text-anchor': 'middle' }, labelText))

      if (node.isHere) {
        g.appendChild(mk('circle', { cx: node.x - wd / 2 + 9, cy: node.y, r: 3.6, fill: '#e04f3a', stroke: '#fff2c2', 'stroke-width': 1.2 }))
      }
      if (node.hasLead) {
        const px = node.x + wd / 2 - 4, py = node.y - H / 2 + 2
        g.appendChild(mk('polygon', {
          points: `${px},${py - 5} ${px + 5},${py} ${px},${py + 5} ${px - 5},${py}`,
          class: 'wm-lead-pip',
        }))
      }

      g.onmouseenter = () => {
        if (this._drag?.moved) return
        this.hoveredArea = node.id
        this._updateWorldHighlights(node.id)
        this.renderWorldInspector(node.id, st, graph)
      }
      g.onmouseleave = () => {
        if (this._drag?.moved) return
        this.hoveredArea = null
        const fallbackId = this.selectedArea || st.areaName
        this._updateWorldHighlights(fallbackId)
        this.renderWorldInspector(fallbackId, st, graph)
      }
      g.onclick = (e) => {
        e.stopPropagation()
        if (performance.now() < (this._suppressClickUntil || 0)) return
        // 直接相邻且可达：一键启程！
        if (node.directReachable && node.directWay) {
          this.close()
          if (st.areaName === '灰水官道' && node.id === '柳渡') {
            this.cb.onNavigatePin?.({ kind: 'exit', locId: 'enter_liudu', exit: node.directWay })
          } else {
            this.cb.onTravelWay?.(node.directWay)
          }
          return
        }
        // 其他区域：锁定选中并高亮最短路径
        this.selectedArea = (this.selectedArea === node.id) ? null : node.id
        const activeId = this.selectedArea || st.areaName
        this._updateWorldHighlights(activeId)
        this.renderWorldInspector(activeId, st, graph)
      }

      layerNodes.appendChild(g)
      this._nodeEls.set(node.id, g)
    }

    svg.append(layerBg, layerHulls, layerEdges, layerNodes)
  }

  _nodeWidth(node) {
    const extra = node.isHere ? 18 : node.directReachable ? 14 : 0
    return Math.max(74, node.name.length * 13 + 22 + extra)
  }

  // 悬停/选中时只切 CSS 类高亮路径与节点，绝不重建 SVG DOM！
  _updateWorldHighlights(targetId) {
    const graph = this._worldGraph
    const curId = this.ctxState?.areaName
    if (!graph || !curId) return
    const route = (targetId && targetId !== curId) ? this._findAreaRoute(graph, curId, targetId) : []
    const routeNodeSet = new Set(route)
    const routeEdgeSet = new Set()
    for (let i = 0; i < route.length - 1; i++) {
      const a = route[i], b = route[i + 1]
      routeEdgeSet.add(a < b ? `${a}|${b}` : `${b}|${a}`)
    }

    for (const [id, el] of this._nodeEls.entries()) {
      el.classList.toggle('selected', id === targetId && id !== curId)
      el.classList.toggle('wm-path-node', routeNodeSet.has(id) && id !== curId && id !== targetId)
    }
    for (const { edge, el } of this._edgeEls) {
      el.classList.toggle('wm-path', routeEdgeSet.has(edge.key))
    }
  }

  renderWorldInspector(areaId, st, graph) {
    const box = this.sideEl
    box.textContent = ''
    const node = graph.nodes.get(areaId) || graph.nodes.get(st.areaName)
    if (!node) return

    const { meta, view, customVals, nm, placeName, known } = st

    // 1. 选中/悬停区域详情卡
    const reg = node.regionObj
    const pill = document.createElement('div')
    pill.className = 'bm-reg-pill'
    pill.style.background = `${reg.color}26`
    pill.style.borderColor = `${reg.color}88`
    pill.style.color = reg.accent || '#f0e2c0'
    pill.textContent = `${reg.name} · ${BIOME_CN[node.biome] || node.biome}`
    box.appendChild(pill)

    const head = document.createElement('div'); head.className = 'bm-sec'
    const statusText = node.isHere
      ? '当前所在区域'
      : node.directReachable
        ? '相邻 · 可直接启程'
        : node.adjacentFromHere
          ? (node.directWay?.how === 'action' ? '相邻 · 需在现场找办法通行' : '相邻 · 眼下暂不可直行')
          : node.isVisited ? '已踏足区域' : '尚未踏足'
    head.innerHTML = `<div class="bm-tag">${statusText}${node.hasLead ? ' · ✦ 风声所指' : ''}</div><h3 class="bm-name"></h3>`
    head.querySelector('.bm-name').textContent = node.name
    box.appendChild(head)

    // 路径指引预览（纯地名串联，不显示任何步数）
    if (!node.isHere) {
      const route = this._findAreaRoute(graph, st.areaName, node.id)
      if (route.length >= 2) {
        const rb = document.createElement('div')
        rb.className = 'bm-route-box'
        const distNote = node.directWay?.length >= 5 ? '（路途颇远）' : node.directWay?.length >= 2 ? '（较远）' : ''
        rb.textContent = `路径：${route.join(' → ')}${distNote}`
        box.appendChild(rb)
      }
    }

    // 若可直接启程，给出醒目一键启程按钮
    if (node.directReachable && node.directWay) {
      const goBtn = document.createElement('button')
      goBtn.className = 'opt-btn primary'
      const dirTxt = DIR_CN[node.directWay.dir] ? `（往${DIR_CN[node.directWay.dir]}）` : ''
      goBtn.textContent = `启程前往 · ${node.name}${dirTxt}`
      goBtn.onclick = () => {
        this.close()
        if (st.areaName === '灰水官道' && node.id === '柳渡') {
          this.cb.onNavigatePin?.({ kind: 'exit', locId: 'enter_liudu', exit: node.directWay })
        } else {
          this.cb.onTravelWay?.(node.directWay)
        }
      }
      box.appendChild(goBtn)
    }

    // 该区域内包含的地点列表（最多显示前 8 个，避免侧栏过长）
    if (node.places.length) {
      const pSec = document.createElement('div'); pSec.className = 'bm-sec'
      const pt = document.createElement('div'); pt.className = 'bm-sec-title'
      pt.textContent = `区域地点（${node.places.length} 处）`
      pSec.appendChild(pt)
      const list = document.createElement('div'); list.className = 'bm-place-list'
      const showAllPlaces = node.isVisited || node.isHere
      for (const pid of node.places.slice(0, 8)) {
        const row = document.createElement('div')
        row.className = `bm-place-item${pid === st.currentLoc ? ' here' : ''}`
        const isIn = meta?.places?.[pid]?.indoor
        const isKnownP = pid === st.currentLoc || known(pid)
        const label = (showAllPlaces || isKnownP) ? `${isIn ? '🚪 ' : ''}${placeName(pid)}` : '未知去处'
        row.innerHTML = `<span></span><span class="bm-place-tag">${pid === st.currentLoc ? '当前' : isKnownP ? '去过' : isIn ? '室内' : '室外'}</span>`
        row.firstChild.textContent = label
        list.appendChild(row)
      }
      pSec.appendChild(list)
      box.appendChild(pSec)
    }

    // 该区域人物（仅展示已见过或当前已知/在场的人物，不剧透未踏足区域的隐藏人物）
    const areaPlaceSet = new Set(node.places)
    const liveChars = Object.entries(view?.places || {})
      .filter(([id, at]) => {
        if (!id.startsWith('char:') || view.holders?.[id]) return false
        const disp = st.displayLocOf ? st.displayLocOf(id, at) : at
        if (!areaPlaceSet.has(disp)) return false
        if (st.isActorPacedIn && !st.isActorPacedIn(id)) return false
        if (!node.isHere && !node.isVisited && !known(id)) return false
        return st.holds(meta?.shown?.[id], view, customVals)
      })
      .map(([id]) => ({ id, name: nm(id), role: meta?.characters?.[id]?.role || '' }))

    if (liveChars.length) {
      const cSec = document.createElement('div'); cSec.className = 'bm-sec'
      const ct = document.createElement('div'); ct.className = 'bm-sec-title'
      ct.textContent = node.isHere ? '本区在场人物' : '已知人物'
      cSec.appendChild(ct)
      const chips = document.createElement('div'); chips.className = 'bm-people'
      for (const ch of liveChars.slice(0, 8)) {
        const chip = document.createElement(node.isHere ? 'button' : 'span')
        chip.className = 'near-chip'
        if (ch.role) chip.title = ch.role
        const img = document.createElement('img'); img.src = portraitDataUrl(ch.id); img.alt = ''
        chip.appendChild(img)
        const sp = document.createElement('span'); sp.textContent = ch.name
        chip.appendChild(sp)
        if (node.isHere) {
          const dispLoc = st.displayLocOf ? st.displayLocOf(ch.id, view.places[ch.id]) : view.places[ch.id]
          chip.onclick = () => { this.close(); this.cb.onNavigateActor?.(ch.id, dispLoc) }
        }
        chips.appendChild(chip)
      }
      cSec.appendChild(chips)
      box.appendChild(cSec)
    }

    // 2. 从当前区域直接相通的出路清单（保留快捷启程列表）
    const adjFromHere = [...(graph.adj.get(st.areaName)?.entries() || [])]
      .map(([nbId, w]) => ({ nb: graph.nodes.get(nbId), w }))
      .filter((x) => x.nb)

    const outSec = document.createElement('div'); outSec.className = 'bm-sec'
    const oh = document.createElement('div'); oh.className = 'bm-sec-title'
    oh.textContent = `从 ${st.areaName} 直通邻区`
    outSec.appendChild(oh)

    if (!adjFromHere.length) {
      const emp = document.createElement('div'); emp.className = 'empty-tip'
      emp.textContent = '这一带眼下没有直接通往别处的路。'
      outSec.appendChild(emp)
    } else {
      for (const { nb, w } of adjFromHere) {
        const btn = document.createElement('button')
        btn.className = 'road-btn'
        const sp1 = document.createElement('span')
        sp1.textContent = nb.isVisited ? nb.name : `${nb.name}（未踏足）`
        const sp2 = document.createElement('span')
        sp2.className = 'road-dir'
        const lenLabel = w.length >= 5 ? ' · 长途' : w.length >= 2 ? ' · 远路' : ''
        sp2.textContent = `往${DIR_CN[w.dir] ?? w.dir}${lenLabel}${w.how === 'action' ? ' · 需办法' : ''}`
        btn.append(sp1, sp2)
        if (nb.directReachable) {
          btn.onclick = () => {
            this.close()
            if (st.areaName === '灰水官道' && nb.id === '柳渡') {
              this.cb.onNavigatePin?.({ kind: 'exit', locId: 'enter_liudu', exit: w })
            } else {
              this.cb.onTravelWay?.(w)
            }
          }
        } else {
          btn.disabled = true
        }
        outSec.appendChild(btn)
      }
    }
    box.appendChild(outSec)

    const leg = document.createElement('div'); leg.className = 'bm-legend'
    leg.innerHTML = '<span><i class="dot-hero"></i>所在</span><span><i class="dot-can"></i>可直达</span><span><i class="dot-lead"></i>风声所指</span>'
    box.appendChild(leg)
  }
}
