// 文字为主的试玩：通过 /api 玩 world 里的引擎。
// 左边是书页：叙述、台词、掷骰和变化按顺序记下来，底下是眼下能做的事（数字键可选，Esc 取消）。
// 右边是去处（这一带的地方和人、通往别处的路）、自己（属性、随身、交情）、听来的话（按人归档）。
// 每一次选择按顺序记在 localStorage，刷新后从开局重放接着玩，也能导出。
const LOG_KEY = 'gamebot-text-log-v1'
const $ = (id) => document.getElementById(id)
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e }
const api = (body) => fetch('/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json())

const ATTR = { strength: '力量', agility: '敏捷', wits: '机智', charm: '魅力' }
const DIR = { east: '东', west: '西', north: '北', south: '南', up: '上', down: '下', in: '里', out: '外' }
const DIRV = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0], up: [0.75, -0.75], down: [-0.75, 0.75], in: [0.75, 0.75], out: [-0.75, -0.75] }

let seed = 1, picks = [], state = null, menu = null, view = null, map = null, names = {}
let path = []
let walkGoes = []          // 最近一次走动时能去的地方和人：菜单开着时右栏照样显示，只是不能点              // 菜单层级：[对谁, 第一级, ...]
let replaying = false, ended = false, busy = false
const visits = {}          // 地方 → 上次离开时这里有谁、有什么（编号集合）
const heard = new Map()    // 说话的人 → [{ where, text }]

// ---------------------------------------------------------------- 小工具
const tgt = (id) => id.slice(id.indexOf(':') + 1)
const seen = new Set()      // 在去处里出现过的地方：去过或者见过路的，就算认得
const known = (id) => id === 'player' || seen.has(id) || (view?.knownNames || []).includes(id) || (view?.knownThings || []).includes(id)
const nm = (id) => names[id] ?? id
const here = () => view?.places?.player
const areaOf = (loc) => map?.places.find((p) => p.id === loc)?.area
const placeName = (loc) => map?.places.find((p) => p.id === loc)?.name ?? nm(loc)
function who(choice) {      // 从选项文字里取出称呼：玩家怎么叫他，这里就怎么叫
  return choice.label.replace(/^和(.+)打交道$/, '$1').replace(/^走到(.+)跟前$/, '$1').replace(/^去找/, '').replace(/^去/, '')
}
function presentAt(loc) {   // 某处现在有哪些玩家认得的人和东西
  return Object.entries(view?.places || {}).filter(([id, at]) => at === loc && id !== 'player' && known(id)).map(([id]) => id)
}
function save() { localStorage.setItem(LOG_KEY, JSON.stringify({ seed, picks })) }

// ---------------------------------------------------------------- 书页
const log = $('log')
function turn(cls = '') {
  const t = el('div', 'turn ' + cls)
  if (!replaying) t.classList.add('fresh')
  for (const old of log.querySelectorAll('.turn:not(.old)')) old.classList.add('old')
  log.appendChild(t)
  return t
}
function addLine(t, by, name, text, voice) {
  const d = el('div', 'line' + (voice ? ' voice' : ''))
  if (name) d.appendChild(el('b', '', name))
  d.appendChild(document.createTextNode(text))
  t.appendChild(d)
  if (name) {
    if (!heard.has(name)) heard.set(name, [])
    heard.get(name).push({ where: placeName(here()), text })
  }
}
function lines(t, r) {
  for (const q of r.replies || []) addLine(t, q.by, q.name ?? (known(q.by) ? nm(q.by) : ''), q.text ?? q.sentence)
  for (const v of r.voices || []) typeof v === 'string' ? addLine(t, '', '', v, true) : addLine(t, v.by, v.name ?? '', v.text ?? v.sentence, true)
}
function scrollDown() { if (!replaying) requestAnimationFrame(() => { log.scrollTop = log.scrollHeight }) }

function deltas(before, after) {          // 这一步让自己变了什么：给玩家看得懂的几项
  const out = []
  const b = before?.numbers || {}, a = after?.numbers || {}
  const label = (k) => {
    const m = k.match(/^(\w+)\((.+)\)$/); if (!m) return null
    const [, what, whom] = m
    if (whom === 'player') return ATTR[what] ?? { health: '生命', coins: '铜钱' }[what] ?? null
    if (what === 'trust' && known(whom)) return `${nm(whom)}的交情`
    return null
  }
  for (const k of new Set([...Object.keys(b), ...Object.keys(a)])) {
    const x = b[k] ?? 0, y = a[k] ?? 0, l = label(k)
    if (x !== y && l) out.push([`${l} ${y > x ? '+' : ''}${y - x}`, y > x ? 'up' : 'down'])
  }
  const mine = (v) => new Set(Object.entries(v?.holders || {}).filter(([, h]) => h === 'player').map(([id]) => id))
  const hb = mine(before), ha = mine(after)
  for (const id of ha) if (!hb.has(id)) out.push([`得到 ${nm(id)}`, 'up'])
  for (const id of hb) if (!ha.has(id)) out.push([`没了 ${nm(id)}`, 'down'])
  return out
}

// ---------------------------------------------------------------- 做一件事
async function choose(choice) {
  const before = view, from = here(), pathBefore = [...path]
  const r = await api({ op: 'choose', state, choice: choice.id })
  if (r.error) { const t = turn(); t.appendChild(el('p', 'me', `（没能做成：${r.error}）`)); scrollDown(); return false }
  picks.push(choice.id); if (!replaying) save()
  state = r.state
  await refresh()

  if (choice.kind === 'open') path = [who(choice)]
  else if (choice.kind === 'cancel') path.pop()
  else if (choice.kind === 'pick' && menu.mode === 'menu' && !r.step && !r.text && !(r.replies || []).length) path.push(choice.label)
  if (menu.mode === 'walk') path = []

  const said = r.saidText, text = r.text, any = said || text || (r.replies || []).length || (r.voices || []).length || r.step
  if (any) {
    const t = turn()
    if (choice.kind === 'go') t.appendChild(el('div', 'act', choice.label))
    else if (choice.kind === 'pick') t.appendChild(el('div', 'act', ['对' + pathBefore[0], ...pathBefore.slice(1), choice.label].join(' · ')))
    if (choice.outcomes && r.outcome) {
      const o = choice.outcomes.find((x) => x.id === r.outcome)
      t.appendChild(el('div', 'dice ' + r.outcome, `掷骰 · ${o?.label ?? r.outcome}`))
    }
    if (said) t.appendChild(el('p', 'me', `你：${said}`))
    const to = here()
    if (to !== from && visits[to]) {        // 回到来过的地方：和上次比，有谁走了、谁来了
      const now = new Set(presentAt(to)), was = visits[to]
      const gone = [...was].filter((id) => !now.has(id)), came = [...now].filter((id) => !was.has(id))
      if (gone.length || came.length) {
        const bits = []
        if (gone.length) bits.push(`不在了：${gone.map(nm).join('、')}`)
        if (came.length) bits.push(`多了：${came.map(nm).join('、')}`)
        t.appendChild(el('div', 'since', `上次来过之后，${bits.join('；')}。`))
      }
    }
    if (text) for (const para of String(text).split(/\n+/)) t.appendChild(el('p', '', para))
    lines(t, r)
    const d = deltas(before, view)
    if (d.length) { const box = el('div', 'delta'); for (const [s, c] of d) box.appendChild(el('span', c, s)); t.appendChild(box) }
    scrollDown()
  }
  if (from && here() !== from) visits[from] = new Set(presentAt(from))
  checkEnding(r.position)
  return true
}

async function approach(choice) {          // 点一个人：走过去，再打开他的菜单
  if (choice.kind === 'open') return choose(choice)
  const id = tgt(choice.id)
  if (!(await choose(choice))) return
  const open = menu.choices.find((c) => c.kind === 'open' && tgt(c.id) === id)
  if (open) await choose(open)
}

function roadGo(w, goes) {               // 走这条路：路口不在脚下就先走到路口
  const g = goes.get(w.to)
  if (g) return () => choose(g)
  const via = goes.get(w.from)
  if (!via) return null
  return async () => {
    if (!(await choose(via))) return
    const next = menu.choices.find((c) => c.kind === 'go' && tgt(c.id) === w.to)
    if (next) await choose(next)
  }
}

async function act(fn) {
  if (busy || ended) return
  busy = true; document.body.classList.add('busy')
  try { await fn() } finally { busy = false; document.body.classList.remove('busy'); render(); scrollDown() }
}

function checkEnding(pos) {
  const e = pos?.ending ?? menu?.position?.ending
  if (!e || ended) return
  ended = true
  const t = turn('ending')
  t.appendChild(el('div', 'act', '收场'))
  t.appendChild(el('h2', '', e.name))
  scrollDown()
}

async function refresh() {
  menu = await api({ op: 'choices', state })
  view = menu.audit?.view ?? view
  if (menu.mode === 'walk') walkGoes = menu.choices.filter((c) => c.kind === 'go')
  for (const c of walkGoes) if (tgt(c.id).startsWith('loc:')) seen.add(tgt(c.id))
  if (view?.places?.player) seen.add(view.places.player)
}

// ---------------------------------------------------------------- 画出来
function render() {
  if (!menu) return
  const loc = here(), area = areaOf(loc)
  $('where').textContent = placeName(loc)
  $('area').textContent = area && area !== placeName(loc) ? area : ''
  $('stage').textContent = menu.position?.stage?.name ? `此时 · ${menu.position.stage.name}` : ''
  let h = 0; for (const ch of area || '') h = (h * 31 + ch.charCodeAt(0)) % 360
  $('scene').style.setProperty('--sky1', `hsl(${h} 18% 64%)`)
  $('scene').style.setProperty('--sky2', `hsl(${(h + 30) % 360} 22% 42%)`)
  $('scene').classList.toggle('raining', !(view?.facts || []).includes('rain_stopped'))
  renderAct(); renderGo(); renderMe(); renderHeard()
}

function button(choice, label, onClick, n) {
  const li = el('li', choice.kind === 'cancel' ? 'cancel' : '')
  const b = el('button')
  if (n != null) b.appendChild(el('span', 'k', String(n)))
  const s = el('span', '', label)
  if (choice.outcomes) s.appendChild(el('span', 'risk', '🎲 要碰运气'))
  if (choice.disabled) { b.disabled = true; s.appendChild(el('span', 'why', choice.reason || '还做不到')) }
  b.appendChild(s)
  b.onclick = () => act(onClick)
  li.appendChild(b)
  return li
}

let hotkeys = []
function renderAct() {
  const list = $('act-list'); list.textContent = ''; hotkeys = []
  const add = (choice, label, fn) => {
    const n = hotkeys.length < 9 && !choice.disabled && choice.kind !== 'cancel' ? hotkeys.length + 1 : null
    if (n) hotkeys.push(fn)
    list.appendChild(button(choice, label, fn, n))
  }
  if (ended) { $('act-title').textContent = '这一局到这里结束了。'; $('act-hint').textContent = '可以在右下角重新开局。'; return }
  if (menu.mode === 'menu') {
    $('act-title').textContent = path.length ? `对${path[0]}${path.length > 1 ? ' · ' + path.slice(1).join(' · ') : ''}` : '要做什么'
    for (const c of menu.choices) add(c, c.label, () => choose(c))
    $('act-hint').textContent = 'Esc 取消，回到上一级'
    return
  }
  const loc = here()
  const near = menu.choices.filter((c) => c.kind === 'open' || (c.kind === 'go' && !tgt(c.id).startsWith('loc:') && view?.places?.[tgt(c.id)] === loc))
  $('act-title').textContent = near.length ? '这里有' : '这里没有别人'
  for (const c of near) add(c, who(c), () => approach(c))
  $('act-hint').textContent = '去别处、找这一带其他地方的人，看右边“去处”'
}

function renderGo() {
  const loc = here(), area = areaOf(loc)
  const goes = new Map(walkGoes.map((c) => [tgt(c.id), c]))
  const walk = menu.mode === 'walk' && !ended

  // 这一带：区里的地方，和在那儿看得到的人
  const box = $('places'); box.textContent = ''
  box.appendChild(el('h3', '', `这一带 · ${area ?? ''}`))
  for (const p of map.places.filter((p) => p.area === area && (p.id === loc || goes.has(p.id) || known(p.id)))) {
    const d = el('div', 'place' + (p.id === loc ? ' here' : ''))
    const b = el('button'); b.appendChild(el('span', '', p.name)); if (p.id === loc) b.appendChild(el('span', 'dir', '你在这里'))
    const g = goes.get(p.id)
    if (g && walk) b.onclick = () => act(() => choose(g)); else b.disabled = p.id !== loc
    d.appendChild(b)
    const people = [...goes.values()].filter((c) => !tgt(c.id).startsWith('loc:') && view.places?.[tgt(c.id)] === p.id && p.id !== loc)
    if (people.length) {
      const w = el('div', 'who')
      for (const c of people) { const pb = el('button', '', who(c)); if (walk) pb.onclick = () => act(() => approach(c)); else pb.disabled = true; w.appendChild(pb) }
      d.appendChild(w)
    }
    box.appendChild(d)
  }

  // 通往别处的路：从这一带出去的路，按方向；靠动作才能过去的路标出来
  const out = map.ways.filter((w) => areaOf(w.from) === area && areaOf(w.to) !== area)
  const roads = $('roads'); roads.textContent = ''
  roads.appendChild(el('h3', '', '通往别处'))
  const seen = new Set()
  for (const w of out) {
    if (seen.has(w.to)) continue; seen.add(w.to)
    const go = roadGo(w, goes), knows = known(w.to)
    const b = el('button', 'road')
    b.appendChild(el('span', '', knows ? placeName(w.to) : '没去过的地方'))
    b.appendChild(el('span', 'dir', `${w.from === here() ? '' : `从${placeName(w.from)}`}往${DIR[w.dir] ?? w.dir}${w.length > 1 ? ` · 路远 ${w.length}` : ''}${w.how === 'action' ? ' · 得想办法过去' : ''}`))
    if (go && walk) b.onclick = () => act(go); else b.disabled = true
    roads.appendChild(b)
  }
  if (!out.length) roads.appendChild(el('div', 'empty', '没有出去的路'))
  drawMap(area, out, goes, walk)
}

function drawMap(area, out, goes, walk) {    // 只画关系：这一带在中间，相邻的区按方位摆开，线上写远近
  const svg = $('map'); svg.textContent = ''
  const NS = 'http://www.w3.org/2000/svg'
  const mk = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e }
  const byArea = new Map()
  for (const w of out) { const a = areaOf(w.to); if (!byArea.has(a)) byArea.set(a, w) }
  const W = (label) => Math.max(48, label.length * 12 + 14), H = 24
  const node = (x, y, label, cls, onClick) => {
    const g = mk('g', { class: cls }), wd = W(label)
    g.appendChild(mk('rect', { x: x - wd / 2, y: y - H / 2, width: wd, height: H, rx: 4 }))
    g.appendChild(mk('text', { x, y: y + 4, 'text-anchor': 'middle' }, label))
    if (onClick) g.onclick = onClick
    return g
  }
  // 先按方位摆，再把互相压着的推开，最后收进画框
  const items = [...byArea].map(([a, w], i) => {
    const [dx, dy] = DIRV[w.dir] ?? [0.7, 0.7]
    const label = known(w.to) ? a : '？'
    return { a, w, label, wd: W(label), x: dx * 100 + (i % 3 - 1) * 2, y: dy * 70 + (i % 2) * 2 }
  })
  const box = { w: W(area ?? '') }
  for (let it = 0; it < 120; it++) {
    for (const p of items) {
      for (const q of [...items, { x: 0, y: 0, wd: box.w, fixed: true }]) {
        if (p === q) continue
        const ox = (p.wd + q.wd) / 2 + 8 - Math.abs(p.x - q.x), oy = H + 8 - Math.abs(p.y - q.y)
        if (ox > 0 && oy > 0) {
          if (ox < oy * 2.2) p.x += (p.x >= q.x ? 1 : -1) * Math.min(ox, 6)
          else p.y += (p.y >= q.y ? 1 : -1) * Math.min(oy, 6)
        }
      }
      p.x = Math.max(-170 + p.wd / 2, Math.min(170 - p.wd / 2, p.x))
      p.y = Math.max(-100, Math.min(100, p.y))
    }
  }
  const edges = mk('g', {}), nodes = mk('g', {})
  for (const { a, w, label, x, y } of items) {
    const go = roadGo(w, goes)
    edges.appendChild(mk('line', { x1: 0, y1: 0, x2: x, y2: y, class: w.how === 'action' ? 'act' : '' }))
    if (w.length > 1) edges.appendChild(mk('text', { x: x * 0.5 + 5, y: y * 0.5 - 3, class: 'len' }, `远 ${w.length}`))
    nodes.appendChild(node(x, y, label, 'other' + (label === '？' ? ' unknown' : '') + (go && walk ? ' can' : ''), go && walk ? () => act(go) : null))
  }
  svg.appendChild(edges); svg.appendChild(nodes)
  svg.appendChild(node(0, 0, area ?? '', 'here'))
}

function renderMe() {
  const n = view?.numbers || {}
  const stats = $('stats'); stats.textContent = ''
  stats.appendChild(el('h3', '', '自己'))
  const row = (k, v) => { const d = el('div', 'stat'); d.appendChild(el('span', '', k)); d.appendChild(v); stats.appendChild(d) }
  for (const [k, l] of Object.entries(ATTR)) {
    const v = n[`${k}(player)`] ?? 0
    const s = el('span', 'pips', '●'.repeat(v) + '○'.repeat(Math.max(0, 5 - v)))
    row(l, s)
  }
  row('生命', el('span', '', `${n['health(player)'] ?? '?'} / 10`))
  row('铜钱', el('span', '', String(n['coins(player)'] ?? 0)))
  stats.appendChild(el('div', 'empty', '要碰运气的事：掷两个骰子加上属性，和难度比。'))

  const bag = $('bag'); bag.textContent = ''
  bag.appendChild(el('h3', '', '随身'))
  const mine = Object.entries(view?.holders || {}).filter(([, h]) => h === 'player').map(([id]) => id)
  if (mine.length) for (const id of mine) bag.appendChild(el('span', 'chip', nm(id)))
  else bag.appendChild(el('div', 'empty', '什么也没带'))

  const tr = $('trust'); tr.textContent = ''
  tr.appendChild(el('h3', '', '交情'))
  const rows = Object.entries(n).map(([k, v]) => [k.match(/^trust\((.+)\)$/)?.[1], v]).filter(([id, v]) => id && known(id) && v)
  if (rows.length) for (const [id, v] of rows) { const d = el('div', 'stat'); d.appendChild(el('span', '', nm(id))); d.appendChild(el('i', '', v > 0 ? `+${v}` : String(v))); tr.appendChild(d) }
  else tr.appendChild(el('div', 'empty', '还没和谁有交情'))
}

function renderHeard() {
  const box = $('heard'); box.textContent = ''
  if (!heard.size) { box.appendChild(el('div', 'empty', '还没听谁说过什么')); return }
  for (const [name, said] of [...heard].reverse()) {
    const d = el('div', 'who-heard'); d.appendChild(el('b', '', name))
    for (const s of said.slice(-6)) { const p = el('p'); p.appendChild(el('small', '', s.where)); p.appendChild(document.createTextNode(s.text)); d.appendChild(p) }
    box.appendChild(d)
  }
}

// ---------------------------------------------------------------- 开局、重放、按键
async function start(fromLog) {
  log.textContent = ''; heard.clear(); for (const k in visits) delete visits[k]
  picks = []; path = []; walkGoes = []; seen.clear(); ended = false
  const s = await api({ op: 'new', seed })
  state = s.state
  await refresh()
  const t = turn()
  if (s.text) for (const para of String(s.text).split(/\n+/)) t.appendChild(el('p', '', para))
  lines(t, s)
  if (fromLog?.length) {                    // 照记录一步步重放，接着上次玩
    replaying = true
    for (const id of fromLog) {
      const c = menu.choices.find((x) => x.id === id)
      if (!c) { const n = turn(); n.appendChild(el('p', 'me', `（记录在这里接不上了：${id}，从这里接着玩）`)); break }
      if (!(await choose(c))) break
    }
    replaying = false
    save()
  }
  render()
  log.scrollTop = log.scrollHeight
}

document.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, textarea')) return
  if (e.key === 'Escape' && menu?.mode === 'menu') { const c = menu.choices.find((x) => x.kind === 'cancel'); if (c) act(() => choose(c)) }
  const i = Number(e.key) - 1
  if (i >= 0 && hotkeys[i]) act(hotkeys[i])
})
for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => {
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b))
  document.querySelectorAll('.pane').forEach((p) => p.classList.toggle('on', p.id === 'pane-' + b.dataset.tab))
}
$('restart').onclick = () => { if (busy) return; localStorage.removeItem(LOG_KEY); act(() => start()) }
$('export').onclick = () => {
  const blob = new Blob([JSON.stringify({ seed, picks }, null, 2)], { type: 'application/json' })
  const a = el('a'); a.href = URL.createObjectURL(blob); a.download = `gamebot-text-${Date.now()}.json`; a.click()
}

;(async () => {
  ;[map, names] = await Promise.all([api({ op: 'map' }), fetch('/names.json').then((r) => r.json())])
  let saved = null
  try { saved = JSON.parse(localStorage.getItem(LOG_KEY) || 'null') } catch {}
  if (saved?.seed) seed = saved.seed
  busy = true
  try { await start(saved?.picks) } finally { busy = false; render() }
})()
