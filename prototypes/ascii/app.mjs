// ASCII 前端试做：引擎和 world/web/ 是同一套，这里只换了画面。
// 键盘：方向键走动 · Tab 换面对的人/物 · F 面对 · 数字键选 · Esc 返回 · Z 站一会 · I 看看自己 · H 手上 · ? 主线 · N 新一局
// 网址后可带 ?seed=7

import { Game } from '../../world/engine/game.mjs'
import { whereIs, heldBy, exitList, descOf, PLAYER } from '../../world/engine/model.mjs'
import { parts } from '../../world/web/world-data.js'
import { layout, render, phaseOf, occupantsOf, PLAYER_SLOT, PW, PH } from './map.mjs'

const game = new Game(parts)
await game.useExternalTalk()

const params = new URLSearchParams(location.search)
let seed = Number(params.get('seed') ?? 1) || 1
const started = game.handle({ op: 'new', seed })
let stateId = started.state

const el = id => document.getElementById(id)
const canvas = el('map')
const ctx = canvas.getContext('2d')
const logEl = el('log')

// 村子中心这一片（REGION.md）。走出去以后视窗跟着你走。
const REGION = { area: 'village', x0: 2, y0: 0, w: 7, h: 5 }
const DIRECTIONS = { ArrowUp: 'north', ArrowDown: 'south', ArrowLeft: 'west', ArrowRight: 'east' }
const DIRECTION_CN = { north: '北', east: '东', south: '南', west: '西', up: '上', down: '下' }
const DIR_ARROW = { north: '↑', east: '→', south: '↓', west: '←', up: '<', down: '>' }
const PAGE_WORDS = 8   // 第 9 个键留给“换一批”

let answer = null           // 引擎这一刻给的选项
let shown = []              // 这一屏实际编了号的选项
let page = 0, lastSlot = ''
let target = null           // 地图上面对着的人/物
let talkWords = []          // 正在拼的那句话
let walkAnim = null         // { from:[x,y], to:[x,y], start }
let lay = null, hot = []
let cw = 9, chH = 18

const stageOf = state => {
  const stages = game.world.story?.stages ?? []
  return stages.find(item => item.id === state.stage) ?? stages[0] ?? null
}

function viewFor(state) {
  const here = game.world.things.get(whereIs(state, PLAYER))
  if (!here || typeof here.x !== 'number') return null
  const inRegion = here.area === REGION.area && here.x >= REGION.x0 && here.x < REGION.x0 + REGION.w && here.y >= REGION.y0 && here.y < REGION.y0 + REGION.h
  if (inRegion) return { ...REGION, inRegion: true }
  return { area: here.area, x0: here.x - 3, y0: here.y - 2, w: 7, h: 5, inRegion: false }
}

// ---------- 日志 ----------
function logBlock(text, { echo, meta } = {}) {
  for (const old of logEl.querySelectorAll('.entry.new')) old.classList.remove('new')
  const entry = document.createElement('div')
  entry.className = 'entry new' + (meta ? ' meta' : '')
  if (echo) {
    const p = document.createElement('p')
    p.className = 'echo'
    p.textContent = '> ' + echo
    entry.appendChild(p)
  }
  for (const chunk of String(text ?? '').split('\n')) {
    if (!chunk.trim()) continue
    const p = document.createElement('p')
    const said = chunk.match(/^([^：「（]{1,10})：(「.*)$/)
    if (said) {
      const who = document.createElement('span')
      who.className = 'who'
      who.textContent = said[1] + '：'
      p.append(who, said[2])
      p.className = 'said'
    } else {
      p.textContent = chunk
      if (/^（.*）$/.test(chunk)) p.className = 'aside'
    }
    entry.appendChild(p)
  }
  logEl.appendChild(entry)
  while (logEl.children.length > 80) logEl.firstChild.remove()
  logEl.scrollTop = logEl.scrollHeight
}

// ---------- 引擎来回 ----------
function take(choice, echoLabel) {
  if (choice.id === '__more') { page += 1; refresh(); return }
  const before = game.get(stateId)
  const mode = answer?.mode
  const from = whereIs(before, PLAYER)
  page = 0
  const result = game.handle({ op: 'choose', state: stateId, choice: choice.id })
  if (result.error) { logBlock(`出错：${result.error}`, { meta: true }); return }
  stateId = result.state
  const after = game.get(stateId)
  // 说话时拼的那句话
  if (mode === 'talk') {
    if (choice.kind === 'cancel') talkWords.pop(); else talkWords.push(choice.label)
  }
  const spoken = [...talkWords]
  const next = game.handle({ op: 'choices', state: stateId })
  if (next.mode !== 'talk') talkWords = []
  // 说完一句：回显整句；拼到一半不回显
  const said = mode === 'talk' && next.mode !== 'talk' && choice.kind !== 'cancel'
  const echo = echoLabel ?? (mode === 'talk' && next.mode === 'talk' ? null : said ? `说：${spoken.join(' ')}` : choice.label)
  if (result.text && result.text.trim()) logBlock(result.text, { echo })
  else if (echo && mode !== 'talk') logBlock('', { echo })
  const to = whereIs(after, PLAYER)
  if (from !== to) { startWalk(before, from, after, to); target = null }
  refresh()
}

function closeMenus() {
  for (let i = 0; i < 8; i++) {
    const now = game.handle({ op: 'choices', state: stateId })
    if (now.mode === 'walk') return
    const cancel = now.choices.find(c => c.kind === 'cancel')
    if (!cancel) return
    stateId = game.handle({ op: 'choose', state: stateId, choice: cancel.id }).state
  }
  talkWords = []
}

function startWalk(before, from, after, to) {
  if (!lay) return
  const a = lay.tileOf(from), b = lay.tileOf(to)
  if (!viewFor(before)?.inRegion || !viewFor(after)?.inRegion) { walkAnim = null; return }
  if (!a || !b || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) { walkAnim = null; return }
  const ca = lay.tileOrigin(a[0], a[1]), cb = lay.tileOrigin(b[0], b[1])
  walkAnim = { from: [ca[0] + PLAYER_SLOT[0], ca[1] + PLAYER_SLOT[1]], to: [cb[0] + PLAYER_SLOT[0], cb[1] + PLAYER_SLOT[1]], start: performance.now() }
}

// ---------- 画面 ----------
function resize() {
  const state = game.get(stateId)
  const view = viewFor(state) ?? REGION
  const probe = layout(state, game.world, view)
  const box = el('mapbox').getBoundingClientRect()
  const usable = Math.max(320, box.width - 4)
  cw = Math.max(6, Math.min(12, Math.floor(usable / probe.cols)))
  chH = Math.round(cw * 2)
  const dpr = window.devicePixelRatio || 1
  canvas.width = probe.cols * cw * dpr
  canvas.height = probe.rows * chH * dpr
  canvas.style.width = probe.cols * cw + 'px'
  canvas.style.height = probe.rows * chH + 'px'
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function frame(now) {
  const state = game.get(stateId)
  const view = viewFor(state)
  if (!view) {
    lay = null
    ctx.fillStyle = '#06080f'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#8f9a86'; ctx.font = '16px monospace'; ctx.textAlign = 'center'
    ctx.fillText('（这里在地图上画不出来——看右边的文字）', canvas.width / 2 / (devicePixelRatio || 1), 80)
  } else {
    lay = layout(state, game.world, view)
    let playerPos = null
    if (walkAnim) {
      const t = Math.min(1, (now - walkAnim.start) / 260)
      playerPos = [walkAnim.from[0] + (walkAnim.to[0] - walkAnim.from[0]) * t, walkAnim.from[1] + (walkAnim.to[1] - walkAnim.from[1]) * t]
      if (t >= 1) walkAnim = null
    }
    const out = render(ctx, cw, chH, state, game.world, lay, { now, playerPos, target, phase: phaseOf(state) })
    hot = out.hot
    positionPopup()
  }
  requestAnimationFrame(frame)
}

function targetsHere(state) {
  const here = game.world.things.get(whereIs(state, PLAYER))
  if (!here) return []
  return occupantsOf(state, game.world, here).map(o => o.id)
}

function refresh() {
  const state = game.get(stateId)
  answer = game.handle({ op: 'choices', state: stateId })
  const here = whereIs(state, PLAYER)
  const place = game.world.things.get(here)
  const phase = phaseOf(state)
  document.body.dataset.phase = phase

  // 顶栏
  const view = viewFor(state)
  el('place').textContent = place?.name ?? '哪里'
  el('away').textContent = view && !view.inRegion ? '（已走出村子中心）' : ''
  const stage = stageOf(state)
  el('stage').textContent = state.ending ? '主线：了结' : stage ? `主线：${stage.name}` : ''

  // 底栏
  const health = state.numbers['health(player)'] ?? 10
  const hearts = '♥'.repeat(Math.max(0, Math.min(10, health))) + '·'.repeat(Math.max(0, 10 - health))
  const day = state.numbers['day(world)'] ?? 1
  const held = heldBy(state, PLAYER).map(id => game.heldLabel(state, id))
  const sun = { day: '☼', dawn: '◐', dusk: '◑', night: '☾' }[phase]
  el('hp').textContent = `生命 ${hearts} ${health}`
  el('time').textContent = `${sun} 第${day}天 ${game.timeWord(state)}`
  el('hands').textContent = held.length ? `手上：${held.join('、')}` : '两手空空'

  // 面对的目标：只在走路时换；菜单里就是菜单的对象
  const targets = targetsHere(state)
  if (!targets.includes(target)) target = targets.find(id => game.world.isPerson(id)) ?? targets[0] ?? null
  const frames = state.ui?.frames ?? []
  const menuTarget = frames[0]?.target ?? null
  if (answer.mode !== 'walk' && menuTarget && menuTarget !== PLAYER) target = menuTarget

  // 这里：描述、出口、能做的事
  el('desc').textContent = descOf(state, place) ?? ''
  const exits = exitList(place ?? {})
  el('exits').replaceChildren(...exits.map(exit => {
    const span = document.createElement('span')
    span.textContent = `${DIR_ARROW[exit.direction] ?? ''}${DIRECTION_CN[exit.direction] ?? exit.direction} ${game.world.name(exit.to)}`
    return span
  }))

  const slot = answer.mode === 'talk' ? `${answer.slot.index}:${answer.slot.name}` : ''
  if (slot !== lastSlot) { lastSlot = slot; page = 0 }

  if (answer.mode === 'walk') {
    // 走路时：方向键管走，数字给“这里能做的事”
    shown = answer.choices.filter(c => !c.id.startsWith('move:'))
    renderList(el('here-list'), shown)
    el('popup').hidden = true
  } else {
    shown = pageOf(answer, answer.choices)
    el('here-list').replaceChildren(note('（菜单打开着：在地图上选，Esc 返回）'))
    openPopup(state, menuTarget)
  }
}

function note(text) { const p = document.createElement('p'); p.className = 'note'; p.textContent = text; return p }

function renderList(container, list) {
  container.replaceChildren(...list.map((choice, index) => {
    const button = document.createElement('button')
    button.className = 'choice ' + (choice.kind ?? '')
    if (choice.id === `open:${target}`) button.classList.add('targeted')
    const key = document.createElement('span')
    key.className = 'key'
    key.textContent = index < 9 ? `${index + 1}` : ' '
    const label = document.createElement('span')
    label.textContent = choice.kind === 'open' && choice.id !== `open:${PLAYER}` ? `${markOf(choice)} ${choice.label}` : choice.label
    button.append(key, label)
    button.addEventListener('click', () => take(choice))
    return button
  }))
}

function markOf(choice) {
  const id = choice.id.slice('open:'.length)
  const name = game.world.name(id)
  return [...name].at(-1)
}

function pageOf(ans, all) {
  const words = all.filter(c => c.kind !== 'cancel')
  const cancel = all.filter(c => c.kind === 'cancel')
  if (ans.mode === 'walk' || words.length <= PAGE_WORDS) return all
  const pages = Math.ceil(words.length / PAGE_WORDS)
  const at = ((page % pages) + pages) % pages
  return [...words.slice(at * PAGE_WORDS, at * PAGE_WORDS + PAGE_WORDS), { id: '__more', kind: 'more', label: `换一批（${at + 1}/${pages}）` }, ...cancel]
}

let popupAnchor = null
function openPopup(state, menuTarget) {
  const popup = el('popup')
  popup.hidden = false
  const name = menuTarget === PLAYER ? '你手上' : menuTarget ? game.world.name(menuTarget) : '……'
  el('popup-title').textContent = name
  const sentence = el('popup-sentence')
  if (answer.mode === 'talk') {
    sentence.hidden = false
    sentence.textContent = `你对${name}：${talkWords.join(' ')}${talkWords.length ? ' ' : ''}▌  ［${answer.slot.name}］`
  } else sentence.hidden = true
  renderList(el('popup-list'), shown)
  popupAnchor = menuTarget
  positionPopup()
}

function positionPopup() {
  const popup = el('popup')
  if (popup.hidden || !lay) return
  const state = game.get(stateId)
  const tile = lay.tileOf(whereIs(state, PLAYER))
  if (!tile) return
  const [ox, oy] = lay.tileOrigin(tile[0], tile[1])
  const box = el('mapbox')
  const mapW = canvas.clientWidth
  const left = canvas.offsetLeft
  let x = (ox + PW + 1) * cw
  const width = popup.offsetWidth
  if (x + width > mapW) x = Math.max(0, (ox - 2) * cw - width)
  let y = Math.max(0, (oy - 1) * chH)
  const height = popup.offsetHeight
  if (y + height > canvas.clientHeight) y = Math.max(0, canvas.clientHeight - height)
  popup.style.left = left + x + 'px'
  popup.style.top = canvas.offsetTop + y + 'px'
  void box; void PH; void popupAnchor
}

function cycleTarget(step) {
  const state = game.get(stateId)
  const targets = targetsHere(state)
  if (!targets.length) return
  const at = targets.indexOf(target)
  target = targets[(at + step + targets.length) % targets.length]
  refresh()
}

function face() {
  if (answer.mode !== 'walk') return
  const pick = answer.choices.find(c => c.id === `open:${target}`) ?? answer.choices.find(c => c.kind === 'open' && c.id !== `open:${PLAYER}`)
  if (pick) take(pick, `面对${pick.label}`)
}

function restart(next) {
  seed = next
  const begun = game.handle({ op: 'new', seed })
  stateId = begun.state
  logEl.replaceChildren()
  target = null; talkWords = []; walkAnim = null
  logBlock(`—— 新的一局 · 种子 ${seed} ——`, { meta: true })
  logBlock(begun.text)
  resize(); refresh()
}

function showGoal() {
  const stage = stageOf(game.get(stateId))
  if (!stage) return
  const what = String(stage.what ?? '').trim()
  const speakable = what && !/玩家|设计|这一幕|应当/.test(what)
  logBlock(`主线 · ${stage.name}${speakable ? `：${what}` : ''}`, { meta: true })
}

document.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey) return
  const key = event.key
  if (key >= '1' && key <= '9') {
    const choice = shown[Number(key) - 1]
    if (choice) { event.preventDefault(); take(choice) }
    return
  }
  if (key === 'Escape') {
    const cancel = answer.choices.find(c => c.kind === 'cancel')
    if (cancel) { event.preventDefault(); take(cancel, answer.mode === 'talk' ? null : '收起') }
    return
  }
  if (key === 'Tab') { event.preventDefault(); if (answer.mode === 'walk') cycleTarget(event.shiftKey ? -1 : 1); return }
  if (key === 'f' || key === 'F' || key === 'Enter' || key === ' ') { event.preventDefault(); face(); return }
  const simple = { z: 'wait', Z: 'wait', i: 'measure', I: 'measure' }[key]
  if (simple) {
    const choice = answer.choices.find(c => c.id === simple)
    if (choice) { event.preventDefault(); take(choice) }
    return
  }
  if (key === 'h' || key === 'H') {
    const choice = answer.choices.find(c => c.id === `open:${PLAYER}`)
    if (choice) { event.preventDefault(); take(choice) }
    return
  }
  if (key === 'n' || key === 'N') { event.preventDefault(); restart(seed + 1); return }
  if (key === '?' || key === '？' || key === '/') { event.preventDefault(); showGoal(); return }
  const direction = DIRECTIONS[key]
  if (direction) {
    event.preventDefault()
    if (answer.mode !== 'walk') { closeMenus(); answer = game.handle({ op: 'choices', state: stateId }) }
    const move = answer.choices.find(c => c.id === `move:${direction}`)
    if (move) take(move)
    else { bump(direction); refresh() }
  }
})

function bump(direction) {
  // 撞墙：不进引擎，只在画面上抖一下
  canvas.classList.remove('bump'); void canvas.offsetWidth; canvas.classList.add('bump')
  el('flash').textContent = `${DIRECTION_CN[direction]}边过不去。`
  clearTimeout(bump.timer)
  bump.timer = setTimeout(() => { el('flash').textContent = '' }, 1400)
}

canvas.addEventListener('click', event => {
  const rect = canvas.getBoundingClientRect()
  const x = Math.floor((event.clientX - rect.left) / cw), y = Math.floor((event.clientY - rect.top) / chH)
  const spot = hot.find(h => y === h.y && x >= h.x && x < h.x + h.w)
  if (!spot) return
  if (answer.mode !== 'walk') { closeMenus(); answer = game.handle({ op: 'choices', state: stateId }) }
  target = spot.id
  face()
})

window.addEventListener('resize', () => { resize(); refresh() })

logBlock(`—— 柳渡 · 种子 ${seed} ——`, { meta: true })
logBlock(started.text)
resize()
refresh()
requestAnimationFrame(frame)
