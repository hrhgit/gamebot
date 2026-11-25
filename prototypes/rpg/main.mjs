// 柳渡 · 传统 RPG 风格的前端试做。
// 引擎是真的（world/engine），所有描述、对话、反应都是引擎返回的文字；这里只管画和接按键。
//
// 走动：房间里一格一格走是前端自己的事，不花游戏时间；跨过房间的开口才去问引擎 move:<方向>，
// 引擎说走过去了才真的走过去（被拦住就留在原地，把引擎的话显示出来）。

import { Game } from '../../world/engine/game.mjs'
import { whereIs, thingsAt, heldBy, PLAYER } from '../../world/engine/model.mjs'
import { parts } from '../../world/web/world-data.js'
import { T, TILE, walkable, drawTile, shimmer, drawProp, propKind, BIG_PROPS, GLOWS, lookOf, drawPerson, drawBeast, hash } from './art.mjs'
import { buildMap, slotsOf, entryOf, CW, CH } from './map.mjs'

const $ = id => document.getElementById(id)
const VW = 336, VH = 208
const canvas = $('view'), ctx = canvas.getContext('2d')
ctx.imageSmoothingEnabled = false
const dark = document.createElement('canvas'); dark.width = VW; dark.height = VH
const dctx = dark.getContext('2d')

// —— 引擎 ——
const game = new Game(parts)
await game.useExternalTalk()
const params = new URLSearchParams(location.search)
let seed = Number(params.get('seed') ?? 1) || 1
let stateId = null

const allPlaces = [...(Array.isArray(game.world.places) ? game.world.places : game.world.places.values())]
const region = allPlaces.filter(p => p.area === 'village' && p.x >= 2 && p.x <= 8 && p.y >= 0 && p.y <= 4)
const regionIds = new Set(region.map(p => p.id))
const regionCells = region.map(place => ({ place, gx: place.x - 2, gy: place.y }))
const STEP = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }
const FACE = { north: 'up', south: 'down', east: 'right', west: 'left' }
const DIR_CN = { north: '北', south: '南', east: '东', west: '西', up: '上', down: '下' }

// —— 画面状态 ——
let map = null, mapKey = '', mapCanvas = null
const player = { x: 0, y: 0, fromX: 0, fromY: 0, t0: 0, moving: false, dir: 'south', frame: 0 }
let entities = []                 // { id, place, x, y, kind:'person'|'beast'|'prop', prop, big, look, dir }
const occupied = new Map()        // "x,y" → entity
const npcDir = new Map()          // 记住 NPC 朝哪边
let currentPlace = null

// —— 菜单 / 文字 ——
let engineMode = 'walk', choices = [], slot = null, openedLabel = ''
let localMenu = null              // 前端自己的“行动”菜单：内容仍是引擎的 choices
let cursor = 0, menuKey = ''
let pages = [], pageAt = 0, typed = 0, typeStart = 0, typingDone = true
const TYPE_MS = 26

// ———————————————————————————— 同步 ————————————————————————————

function stateNow() { return game.get(stateId) }

function newGame(nextSeed) {
  seed = nextSeed
  const begun = game.handle({ op: 'new', seed })
  stateId = begun.state
  mapKey = ''; currentPlace = null
  $('log-body').replaceChildren()
  log(`—— 种子 ${seed} ——`)
  sync(null)
  say(begun.text)
}

/** 引擎走完一步之后：地图、人、菜单都按引擎的状态重摆。 */
function sync(movedDir) {
  const state = stateNow()
  const here = whereIs(state, PLAYER)
  const inRegion = regionIds.has(here)
  const key = inRegion ? 'region' : `solo:${here}`
  const changedPlace = here !== currentPlace
  if (key !== mapKey) {
    const place = game.world.things.get(here)
    map = inRegion ? buildMap(regionCells) : buildMap([{ place: place ?? { id: here, name: '某处', exits: {} }, gx: 0, gy: 0 }], { margin: [3, 3, 3, 3] })
    mapKey = key
    paintMap()
    layout(state)
    placePlayer(here, movedDir)
  } else {
    layout(state)
    if (map.cellOf(player.x, player.y) !== here) placePlayer(here, movedDir)
  }
  currentPlace = here
  if (changedPlace) banner(game.world.name(here), inRegion ? '' : '村子中心以外 · 简图')
  refreshChoices()
  hud(state)
}

function placePlayer(here, movedDir) {
  player.moving = false
  let spot = movedDir ? entryOf(map, here, movedDir) : null
  const o = map.origin(here)
  if (!spot && o) spot = { x: o.x + 4, y: o.y + 3 }
  if (!spot) return
  // 被人或东西挡着就就近找一格
  const free = (x, y) => walkable(map.tile(x, y)) && !occupied.has(`${x},${y}`) && map.cellOf(x, y) === here
  if (!free(spot.x, spot.y)) {
    outer: for (let r = 1; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (free(spot.x + dx, spot.y + dy)) { spot = { x: spot.x + dx, y: spot.y + dy }; break outer }
    }
  }
  player.x = player.fromX = spot.x
  player.y = player.fromY = spot.y
  if (movedDir) player.dir = movedDir
}

/** 把每个房间里的人和东西摆到格子上。位置按 id 算，同一个人每次都站在差不多的地方。 */
function layout(state) {
  entities = []
  occupied.clear()
  const take = (x, y, e) => { occupied.set(`${x},${y}`, e); entities.push(e) }
  for (const d of map.decor) {
    const slots = slotsOf(map, d.place), o = map.origin(d.place)
    let at = d.at ? [o.x + d.at[0], o.y + d.at[1]] : slots[hash(d.place, d.kind) % slots.length]
    if (occupied.has(`${at[0]},${at[1]}`)) at = slots.find(([x, y]) => !occupied.has(`${x},${y}`))
    if (at) take(at[0], at[1], { id: `decor:${d.kind}`, place: d.place, x: at[0], y: at[1], kind: 'prop', prop: d.kind, big: true, decor: true })
  }
  for (const placeId of map.cells.keys()) {
    const ids = thingsAt(state, placeId).filter(id => id !== PLAYER)
    const rank = id => game.world.things.get(id)?.fixed ? 0 : game.world.isCharacter(id) ? 1 : 2
    ids.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1))
    const slots = slotsOf(map, placeId)
    const o = map.origin(placeId)
    for (const id of ids) {
      const thing = game.world.things.get(id) ?? {}
      const isChar = game.world.isCharacter(id)
      const prop = isChar ? null : propKind(id, thing)
      let at = null
      if (prop === 'boat') { // 船放在水上，靠着栈桥
        for (const [lx, ly] of [[CW - 1, 1], [CW - 1, CH - 2], [CW, 1], [CW, 2]]) {
          const x = o.x + lx, y = o.y + ly
          if (map.tile(x, y) === TILE.WATER && !occupied.has(`${x},${y}`)) { at = [x, y]; break }
        }
      }
      if (!at) {
        const start = hash(id) % slots.length
        for (let i = 0; i < slots.length; i++) {
          const [x, y] = slots[(start + i * 7) % slots.length]
          if (!occupied.has(`${x},${y}`) && !(x === player.x && y === player.y && placeId === currentPlace)) { at = [x, y]; break }
        }
      }
      if (!at) continue
      const e = { id, place: placeId, x: at[0], y: at[1], name: game.world.name(id) }
      if (isChar) {
        e.kind = game.world.isPerson(id) ? 'person' : 'beast'
        e.look = lookOf(id)
        e.dir = npcDir.get(id) ?? ['down', 'left', 'right', 'down'][hash(id, 'd') % 4]
      } else {
        e.kind = 'prop'; e.prop = prop; e.big = BIG_PROPS.has(prop)
      }
      take(at[0], at[1], e)
    }
  }
}

function refreshChoices() {
  const answer = game.handle({ op: 'choices', state: stateId })
  engineMode = answer.mode
  choices = answer.choices ?? []
  slot = answer.slot ?? null
  if (engineMode !== 'walk') localMenu = null
  const key = `${engineMode}|${slot?.index ?? ''}|${choices.map(c => c.id).join(',')}`
  if (key !== menuKey) { menuKey = key; cursor = 0 }
  renderMenu()
}

/** 选一项：交给引擎，显示引擎的话，按新状态重摆。 */
function choose(choiceId, movedDir = null) {
  const result = game.handle({ op: 'choose', state: stateId, choice: choiceId })
  if (result.error) { say(`（出错：${result.error}）`); return null }
  stateId = result.state
  sync(movedDir)
  if (result.text) say(result.text)
  return result
}

// ———————————————————————————— 走动 ————————————————————————————

const held = []
const queued = [] // 轻按一下也要走一格：按下就记一步，轮到了再走（最多攒 4 步）
function tryStep(dir) {
  const [dx, dy] = STEP[dir]
  player.dir = dir
  const nx = player.x + dx, ny = player.y + dy
  const here = map.cellOf(player.x, player.y)
  const trigger = map.triggers.get(`${nx},${ny}`)
  if (trigger) { if (trigger.place === here) engineMove(dir, null); return }
  if (!walkable(map.tile(nx, ny)) || occupied.has(`${nx},${ny}`)) return
  const next = map.cellOf(nx, ny)
  if (next && here && next !== here) { engineMove(dir, { x: nx, y: ny, place: next }); return }
  animateTo(nx, ny)
}

function engineMove(dir, target) {
  const id = `move:${dir}`
  if (!choices.some(c => c.id === id)) return
  if (target) {
    // 先假设走得过去（让动画从老位置开始），引擎不让走就退回来。
    const back = { x: player.x, y: player.y }
    animateTo(target.x, target.y)
    const result = game.handle({ op: 'choose', state: stateId, choice: id })
    if (result.error) { say(`（出错：${result.error}）`); return }
    stateId = result.state
    const now = whereIs(stateNow(), PLAYER)
    if (now !== target.place) { player.x = player.fromX = back.x; player.y = player.fromY = back.y; player.moving = false }
    sync(dir)
    if (result.text) say(result.text)
    return
  }
  choose(id, dir)
}

function animateTo(x, y) {
  player.fromX = player.x; player.fromY = player.y
  player.x = x; player.y = y
  player.t0 = performance.now(); player.moving = true
  player.frame ^= 1
}

function facedEntity() {
  const [dx, dy] = STEP[player.dir]
  return occupied.get(`${player.x + dx},${player.y + dy}`) ?? null
}
function openChoiceFor(entity) {
  return entity ? choices.find(c => c.id === `open:${entity.id}`) : null
}

function interact() {
  const e = facedEntity()
  const open = openChoiceFor(e)
  if (open) {
    if (e.kind !== 'prop') { // 转过来看着你
      const back = { up: 'down', down: 'up', left: 'right', right: 'left' }[FACE[player.dir]]
      npcDir.set(e.id, back); e.dir = back
    }
    openedLabel = open.label
    choose(open.id)
    return true
  }
  return false
}

/** 空格/F 面前没人时：把引擎这一刻能做的事列出来（等一会、看看自己、随身的东西、上下楼……）。 */
function openActionMenu() {
  if (engineMode !== 'walk') return
  const here = currentPlace
  const place = game.world.things.get(here)
  const drawable = dir => {
    if (!STEP[dir]) return false
    const exit = place?.exits?.[dir]
    const to = typeof exit === 'string' ? exit : exit?.to
    const o = map.origin(here)
    const [dx, dy] = STEP[dir]
    const neighbor = o && map.cellOf(o.x + 4 + dx * (dx ? CW : 0), o.y + 3 + dy * (dy ? CH : 0))
    return !neighbor || neighbor === to
  }
  const items = choices.filter(c => !(c.kind === 'move' && c.id.startsWith('move:') && drawable(c.id.slice(5))))
    .map(c => c.id.startsWith('move:') && DIR_CN[c.id.slice(5)] && !/走/.test(c.label) ? { ...c, label: `往${DIR_CN[c.id.slice(5)]}：${c.label}` } : c)
  localMenu = { title: game.world.name(here), items: [...items, { id: '__close', label: '关上', kind: 'cancel' }] }
  cursor = 0
  renderMenu()
}

// ———————————————————————————— 文字框 ————————————————————————————

function log(text) {
  const p = document.createElement('p'); p.textContent = text
  const body = $('log-body'); body.appendChild(p)
  while (body.children.length > 200) body.firstChild.remove()
}

function say(text) {
  if (!text) return
  log(text)
  const box = $('msg'); box.classList.remove('hidden')
  pages = paginate(String(text))
  pageAt = 0
  startTyping()
}

function paginate(text) {
  const el = $('msg-text')
  const style = getComputedStyle(el)
  const font = parseFloat(style.fontSize), lineH = parseFloat(style.lineHeight) || font * 1.55
  const perLine = Math.max(8, Math.floor(el.clientWidth / (font * 1.04)) - 1)
  const perPage = Math.max(2, Math.floor(el.clientHeight / lineH))
  const lines = []
  for (const raw of text.split('\n')) {
    if (!raw.trim()) continue
    // 段落之间不空行，段首空两格（老式 RPG 文字框的排法）；说话的行、括号里的提示不缩进。
    const para = /^[^：「」\s（]{1,10}：「/.test(raw) || /^[（—]/.test(raw) ? raw : `　　${raw}`
    let cur = '', width = 0
    for (const ch of para) {
      const w = /[\x00-\xff]/.test(ch) ? 0.55 : 1
      if (width + w > perLine && !/[，。、；：！？」』）》…—,.!?]/.test(ch)) { lines.push(cur); cur = ''; width = 0 }
      cur += ch; width += w
    }
    lines.push(cur)
  }
  while (lines.length && lines[lines.length - 1] === '') lines.pop()
  const out = []
  for (let i = 0; i < lines.length; i += perPage) {
    const chunk = lines.slice(i, i + perPage)
    while (chunk.length && chunk[0] === '') chunk.shift()
    if (chunk.length) out.push(chunk.join('\n'))
  }
  return out.length ? out : ['']
}

function startTyping() { typed = 0; typeStart = performance.now(); typingDone = false; renderMsg() }
function finishTyping() { typed = Infinity; typingDone = true; renderMsg() }
const msgOpen = () => !$('msg').classList.contains('hidden')
const morePages = () => msgOpen() && pageAt < pages.length - 1
const reading = () => msgOpen() && (!typingDone || morePages())

const esc = s => s.replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]))
function renderMsg() {
  const page = pages[pageAt] ?? ''
  const shown = typed === Infinity ? page : page.slice(0, typed)
  // 只做排版：“某某：「”前面的名字上色。文字本身原样来自引擎。
  $('msg-text').innerHTML = shown.split('\n').map(line => {
    const m = line.match(/^([^：「」\s（]{1,10})：(?=「)/)
    if (m) return `<span class="who">${esc(m[1])}</span>：${esc(line.slice(m[0].length))}`
    if (/^（.*）?$/.test(line)) return `<span class="note">${esc(line)}</span>`
    return esc(line)
  }).join('\n')
  $('msg-more').style.visibility = typingDone && morePages() ? 'visible' : 'hidden'
  renderMenuDim()
}

function hideMsg() { $('msg').classList.add('hidden'); renderMenuDim() }

// ———————————————————————————— 菜单 ————————————————————————————

function menuItems() {
  if (localMenu) return localMenu.items
  if (engineMode === 'walk') return []
  return choices
}
function menuCols(n) { return n > 18 ? 3 : n > 8 ? 2 : 1 }

function renderMenu() {
  const items = menuItems()
  const box = $('menu')
  if (!items.length) { box.classList.add('hidden'); return }
  box.classList.remove('hidden')
  const title = localMenu ? localMenu.title
    : engineMode === 'talk' ? `说一句话 · ${slot?.name ?? ''}`
      : openedLabel || '菜单'
  $('menu-title').textContent = title
  const list = $('menu-list')
  list.style.setProperty('--cols', menuCols(items.length))
  list.replaceChildren(...items.map((c, i) => {
    const d = document.createElement('div')
    d.className = `item ${c.kind === 'cancel' ? 'cancel' : ''} ${i === cursor ? 'cur' : ''}`
    d.textContent = c.label
    d.addEventListener('mouseenter', () => { cursor = i; markCursor() })
    d.addEventListener('click', () => { cursor = i; pick() })
    return d
  }))
  markCursor()
  renderMenuDim()
}
function markCursor() {
  const list = $('menu-list')
  ;[...list.children].forEach((el, i) => el.classList.toggle('cur', i === cursor))
  list.children[cursor]?.scrollIntoView({ block: 'nearest' })
}
function renderMenuDim() {
  const box = $('menu')
  box.classList.toggle('dim', reading())
  box.classList.toggle('solo', !msgOpen())
}
function moveCursor(dx, dy) {
  const items = menuItems(); if (!items.length) return
  const cols = menuCols(items.length)
  let next = cursor + dx + dy * cols
  if (next < 0) next = dy ? (cursor % cols) + Math.floor((items.length - 1 - cursor % cols) / cols) * cols : items.length - 1
  if (next >= items.length) next = dy ? cursor % cols : 0
  cursor = Math.max(0, Math.min(items.length - 1, next))
  markCursor()
}
function pick() {
  const items = menuItems()
  const c = items[cursor]
  if (!c) return
  if (localMenu) {
    localMenu = null
    if (c.id === '__close') { renderMenu(); return }
    if (c.kind === 'open') openedLabel = c.label
    const dir = c.id.startsWith('move:') ? c.id.slice(5) : null
    choose(c.id, STEP[dir] ? dir : null)
    return
  }
  choose(c.id)
}
function cancel() {
  if (localMenu) { localMenu = null; renderMenu(); return true }
  if (engineMode !== 'walk') {
    const c = choices.find(x => x.kind === 'cancel')
    if (c) { choose(c.id); return true }
  }
  if (msgOpen()) { hideMsg(); return true }
  return false
}

function confirm() {
  if (msgOpen() && !typingDone) { finishTyping(); return }
  if (morePages()) { pageAt++; startTyping(); return }
  if (menuItems().length) { pick(); return }
  if (engineMode === 'walk' && interact()) return
  if (msgOpen()) { hideMsg(); return }
  openActionMenu()
}

// ———————————————————————————— HUD ————————————————————————————

function stageOf(state) {
  const stages = game.world.story?.stages ?? []
  return stages.find(item => item.id === state.stage) ?? stages[0] ?? null
}
function hud(state) {
  $('hud-place').textContent = `${game.world.name(currentPlace)}　${game.timeWord(state)}`
  const items = heldBy(state, PLAYER).map(id => game.heldLabel(state, id))
  const hold = items.length ? `手上：${items.slice(0, 3).join('、')}${items.length > 3 ? ` 等 ${items.length} 件` : ''}` : '两手空空'
  $('hud-status').textContent = `生命 ${state.numbers['health(player)'] ?? 10} · ${hold}`
  const stage = stageOf(state)
  $('quest').textContent = state.ending ? '主线 · 了结' : stage ? `主线 · ${stage.name}` : ''
}
function showGoal() {
  const stage = stageOf(stateNow())
  if (!stage) return
  const what = String(stage.what ?? '').trim()
  const speakable = what && !/玩家|设计|这一幕|应当/.test(what)
  say(`（主线 · ${stage.name}${speakable ? `：${what}` : ''}）`)
}
let bannerTimer = 0
function banner(name, sub) {
  const b = $('banner')
  b.innerHTML = `${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}`
  b.classList.add('on')
  clearTimeout(bannerTimer)
  bannerTimer = setTimeout(() => b.classList.remove('on'), 1600)
}

// ———————————————————————————— 画 ————————————————————————————

function paintMap() {
  mapCanvas = document.createElement('canvas')
  mapCanvas.width = map.w * T; mapCanvas.height = map.h * T
  const c = mapCanvas.getContext('2d')
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) drawTile(c, map.tile(x, y), x, y)
}

/** 时辰 → 天色。夜里在人和火边上挖出亮光。 */
function skyOf(state) {
  const hour = state.numbers['hour(world)'] ?? 12
  const night = state.facts.includes('night(world)')
  let a = 0, tint = null
  if (hour >= 21 || hour < 4) a = 0.62
  else if (hour >= 19) a = 0.42
  else if (hour >= 17) { a = 0.12; tint = 'rgba(255,120,40,0.16)' }
  else if (hour < 6) a = 0.4
  else if (hour < 7) { a = 0.1; tint = 'rgba(255,170,190,0.14)' }
  if (night && a < 0.5) a = 0.58
  return { a, tint }
}

function render(now) {
  if (!map) return
  const state = stateNow()
  // 玩家的位置（补间）
  let k = 1
  if (player.moving) { k = Math.min(1, (now - player.t0) / 150); if (k >= 1) player.moving = false }
  const fx = player.fromX + (player.x - player.fromX) * k, fy = player.fromY + (player.y - player.fromY) * k
  const pxp = fx * T + 8, pyp = fy * T + 8
  const mw = map.w * T, mh = map.h * T
  const anchorY = msgOpen() ? 0.36 : 0.5
  const camX = mw <= VW ? (mw - VW) / 2 : Math.max(0, Math.min(mw - VW, pxp - VW / 2))
  const camY = mh <= VH ? (mh - VH) / 2 : Math.max(0, Math.min(mh - VH, pyp - VH * anchorY))
  const cx = Math.round(camX), cy = Math.round(camY)

  ctx.fillStyle = '#0c0c14'; ctx.fillRect(0, 0, VW, VH)
  ctx.drawImage(mapCanvas, -cx, -cy)
  // 水面
  const x0 = Math.max(0, cx / T | 0), y0 = Math.max(0, cy / T | 0)
  for (let ty = y0; ty <= Math.min(map.h - 1, y0 + VH / T + 1); ty++) for (let tx = x0; tx <= Math.min(map.w - 1, x0 + VW / T + 1); tx++) {
    if (map.tile(tx, ty) === TILE.WATER) shimmer(ctx, tx * T - cx, ty * T - cy, now, tx, ty)
  }
  // 人和东西按 y 排序
  const sprites = entities.map(e => ({ y: e.y, e })).concat([{ y: fy + 0.01, me: true }])
  sprites.sort((a, b) => a.y - b.y)
  const faced = engineMode === 'walk' && !localMenu ? facedEntity() : null
  for (const s of sprites) {
    if (s.me) {
      const walking = player.moving && k < 1
      drawPerson(ctx, lookOf('player'), Math.round(fx * T - cx), Math.round(fy * T - cy) - 2, FACE[player.dir], walking ? player.frame : 0)
      continue
    }
    const e = s.e, sx = e.x * T - cx, sy = e.y * T - cy
    if (sx < -32 || sy < -40 || sx > VW + 16 || sy > VH + 16) continue
    const bob = e.kind === 'person' && ((now / 600 + hash(e.id) % 7) | 0) % 2 ? 0 : 0
    if (e.kind === 'person') drawPerson(ctx, e.look, sx, sy - 2, e.dir, 0, bob)
    else if (e.kind === 'beast') drawBeast(ctx, e.id, sx, sy, e.dir, ((now / 400) | 0) % 2)
    else if (e.big) drawProp(ctx, e.prop, sx, sy, now)
    else drawProp(ctx, e.prop, sx, sy + 1, now)
  }
  // 面前的人/东西能说话、能看：头顶冒一个小气泡
  if (faced && openChoiceFor(faced)) {
    const sx = faced.x * T - cx, sy = faced.y * T - cy - 12 - (((now / 300) | 0) % 2)
    ctx.fillStyle = '#fff'; ctx.fillRect(sx + 4, sy, 9, 7); ctx.fillRect(sx + 3, sy + 1, 11, 5); ctx.fillRect(sx + 6, sy + 7, 2, 2)
    ctx.fillStyle = '#222'; ctx.fillRect(sx + 5, sy + 3, 1, 1); ctx.fillRect(sx + 8, sy + 3, 1, 1); ctx.fillRect(sx + 11, sy + 3, 1, 1)
    if (faced.name) {
      ctx.font = '7px "SimSun", serif'; ctx.textBaseline = 'bottom'
      const w = ctx.measureText(faced.name).width
      ctx.fillStyle = 'rgba(10,14,50,0.8)'; ctx.fillRect(Math.round(sx + 8 - w / 2 - 2), sy - 10, Math.ceil(w) + 4, 9)
      ctx.fillStyle = '#fff'; ctx.fillText(faced.name, Math.round(sx + 8 - w / 2), sy)
    }
  }
  // 天色
  const sky = skyOf(state)
  if (sky.tint) { ctx.fillStyle = sky.tint; ctx.fillRect(0, 0, VW, VH) }
  if (sky.a > 0) {
    dctx.globalCompositeOperation = 'source-over'
    dctx.clearRect(0, 0, VW, VH)
    dctx.fillStyle = `rgba(8,12,48,${sky.a})`; dctx.fillRect(0, 0, VW, VH)
    dctx.globalCompositeOperation = 'destination-out'
    const hole = (x, y, r, flick = 0) => {
      const g = dctx.createRadialGradient(x, y, 0, x, y, r + flick)
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)')
      dctx.fillStyle = g; dctx.fillRect(x - r - 4, y - r - 4, (r + 4) * 2, (r + 4) * 2)
    }
    hole(pxp - cx, pyp - cy, 44)
    const warm = []
    for (const e of entities) {
      const glow = e.kind === 'prop' && GLOWS[e.prop]
      if (!glow) continue
      const gx = e.x * T - cx + 8, gy = e.y * T - cy + 8
      if (gx < -80 || gy < -80 || gx > VW + 80 || gy > VH + 80) continue
      const flick = Math.sin(now / 90 + e.x) * 2
      hole(gx, gy, glow[0], flick); warm.push([gx, gy, glow])
    }
    ctx.drawImage(dark, 0, 0)
    ctx.globalCompositeOperation = 'lighter'
    for (const [gx, gy, [r, col]] of warm) {
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, r * 0.7)
      g.addColorStop(0, `${col}0.35)`); g.addColorStop(1, `${col}0)`)
      ctx.fillStyle = g; ctx.fillRect(gx - r, gy - r, r * 2, r * 2)
    }
    ctx.globalCompositeOperation = 'source-over'
  }
}

let lastIdle = 0
function loop(now) {
  // 字一个个出来
  if (msgOpen() && !typingDone) {
    const n = Math.floor((now - typeStart) / TYPE_MS)
    if (n !== typed) { typed = n; if (typed >= (pages[pageAt] ?? '').length) { typingDone = true; typed = Infinity } renderMsg() }
  }
  // 按住方向键一直走
  if (!player.moving && (queued.length || held.length) && engineMode === 'walk' && !localMenu && $('log').classList.contains('hidden')) tryStep(queued.shift() ?? held[held.length - 1])
  else if (engineMode !== 'walk' || localMenu) queued.length = 0
  // NPC 偶尔转个身
  if (now - lastIdle > 2200) {
    lastIdle = now
    const people = entities.filter(e => e.kind !== 'prop' && e.place !== currentPlace)
    const e = people[(Math.random() * people.length) | 0]
    if (e) { e.dir = ['down', 'left', 'right', 'up'][(Math.random() * 4) | 0]; npcDir.set(e.id, e.dir) }
  }
  render(now)
  requestAnimationFrame(loop)
}

// ———————————————————————————— 按键 ————————————————————————————

const KEY_DIR = { ArrowUp: 'north', ArrowDown: 'south', ArrowLeft: 'west', ArrowRight: 'east', w: 'north', s: 'south', a: 'west', d: 'east', W: 'north', S: 'south', A: 'west', D: 'east' }
document.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  const key = event.key
  const logOpen = !$('log').classList.contains('hidden')
  if (key === 'l' || key === 'L') { event.preventDefault(); $('log').classList.toggle('hidden'); const b = $('log-body'); b.scrollTop = b.scrollHeight; return }
  if (logOpen) { if (key === 'Escape') $('log').classList.add('hidden'); return }
  const dir = KEY_DIR[key]
  if (dir) {
    event.preventDefault()
    if (menuItems().length) {
      if (event.repeat && reading()) return
      moveCursor(dir === 'east' ? 1 : dir === 'west' ? -1 : 0, dir === 'south' ? 1 : dir === 'north' ? -1 : 0)
      return
    }
    if (!held.includes(dir)) held.push(dir)
    if (!event.repeat && queued.length < 4) queued.push(dir)
    return
  }
  if (key === 'Enter' || key === ' ' || key === 'f' || key === 'F' || key === 'z' || key === 'Z') { event.preventDefault(); if (!event.repeat) confirm(); return }
  if (key === 'Escape' || key === 'x' || key === 'X' || key === 'Backspace') { event.preventDefault(); cancel(); return }
  if (key >= '1' && key <= '9' && menuItems().length && !reading()) { const i = Number(key) - 1; if (menuItems()[i]) { cursor = i; pick() } return }
  if ((key === 'i' || key === 'I') && engineMode === 'walk') { const c = choices.find(x => x.id === 'open:player'); if (c) { openedLabel = c.label; choose(c.id) } return }
  if (key === '?' || key === '？' || key === '/') { event.preventDefault(); showGoal(); return }
  if (key === 'n' || key === 'N') { event.preventDefault(); newGame(seed + 1) }
})
document.addEventListener('keyup', event => {
  const dir = KEY_DIR[event.key]
  if (dir) { const i = held.indexOf(dir); if (i >= 0) held.splice(i, 1) }
})
window.addEventListener('blur', () => { held.length = 0 })

// 画面按窗口缩放（尽量整数倍，像素不糊）
function fit() {
  const s = Math.min(innerWidth / VW, (innerHeight - 30) / (VH + 10))
  const scale = s >= 2 ? Math.floor(s * 2) / 2 : Math.max(1, s)
  document.documentElement.style.setProperty('--s', scale)
  if (pages.length && msgOpen()) { const t = pages.join('\n'); pages = paginate(t); pageAt = Math.min(pageAt, pages.length - 1); renderMsg() }
}
addEventListener('resize', fit)
fit()

$('loading').remove()
newGame(seed)
requestAnimationFrame(loop)

// 调试用：控制台里 window.rpg 看状态
window.rpg = { game, get map() { return map }, occupied, get mode() { return engineMode }, get choices() { return choices }, get state() { return stateNow() }, get place() { return currentPlace }, player, get entities() { return entities }, choose }
