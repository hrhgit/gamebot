// a2 的检查：内容里的“哑巴”和“打架”。
//
// 引擎不会替内容作者抱怨的东西，这里替他们抱怨：
//   1. 菜单指向了不存在的动作（玩家点了没反应）
//   2. 敌人的办法挂在不存在的角色上（永远点不到）
//   3. 两条规则的 when 一模一样、又一样具体、条件条数也一样（谁赢只看文件顺序，很容易踩）
//   4. shown_when / needs 写成了引擎认不出的说法（引擎会当成“永远满足”，条件等于没写）
//
// 退出码 0 表示没问题。

import { readFileSync, readdirSync } from 'node:fs'
import { loadAll } from '../engine/load.mjs'
import { makeWorld, exitList, createState, whereIs, PLAYER, descOf, addFact } from '../engine/model.mjs'

const parts = await loadAll()
const world = makeWorld(parts)
const problems = []
const warnings = []
const problem = text => { if (problems.length < 40) problems.push(text) }
// 只是“可能撞车”的提醒，不算错：同一个 when 上挂了条件数一样多的规则，谁赢看文件顺序。
const warn = text => { if (warnings.length < 40) warnings.push(text) }

const actions = world.behaviors.actions ?? {}
const encounters = world.behaviors.encounters ?? {}

// ---- 1. 菜单指向的动作 ----
for (const [trait, definition] of Object.entries(world.behaviors.traits ?? {})) {
  for (const entry of definition.menu ?? []) {
    const label = entry.label ?? '（没有名字的选项）'
    if (entry.opens !== undefined) {
      const known = ['talk', 'pick_held_item', 'list_contents', 'contents', 'strategies']
      if (!known.includes(entry.opens)) problem(`性质 ${trait} 的「${label}」opens 了不认识的子菜单「${entry.opens}」`)
      else if (entry.opens === 'pick_held_item' && entry.then !== undefined && !actions[entry.then] && !hasStrategy(entry.then)) {
        problem(`性质 ${trait} 的「${label}」选完东西要做「${entry.then}」，但 behaviors 里没有这件事`)
      }
      continue
    }
    if (entry.does !== undefined && !actions[entry.does] && !hasStrategy(entry.does)) {
      problem(`性质 ${trait} 的「${label}」要做「${entry.does}」，但 behaviors 里没有这件事`)
    }
  }
}

function hasStrategy(name) {
  return Object.values(encounters).some(list => Array.isArray(list) && list.some(item => item.does === name || item.then === name))
}

// ---- 2. 敌人的办法挂在谁身上 ----
for (const [id, list] of Object.entries(encounters)) {
  if (!world.things.has(id)) { problem(`encounters 里的「${id}」不是世界里有的东西`); continue }
  const traits = world.traits(id)
  const canOpen = traits.includes('foe') || Object.values(world.behaviors.traits ?? {}).some(definition =>
    (definition.menu ?? []).some(entry => entry.opens === 'strategies') && traits.some(trait => world.behaviors.traits[trait] === definition))
  if (!canOpen) problem(`${world.name(id)}（${id}）有 ${list.length} 种对付办法，但它既不是 foe、也没有 opens:"strategies" 的性质，玩家永远点不到`)
  for (const strategy of list ?? []) {
    if (!strategy.does && !strategy.then) problem(`${id} 的一条办法「${strategy.label ?? '?'}」没有 does/then`)
  }
}

// ---- 3. 两条规则抢同一个触发 ----
const groups = new Map()
const rulesById = new Map()
for (const rule of parts.rules ?? []) {
  rulesById.set(rule.id, rule)
  const when = rule.when ?? {}
  const text = when.heard ?? when.saw ?? (when.tick !== undefined ? 'tick' : '')
  if (!text) continue
  let fixed = 0
  let vars = 0
  for (const token of String(text).match(/\$[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*:[A-Za-z_][A-Za-z0-9_]*|\?/g) ?? []) {
    if (token.startsWith('$')) vars++
    else fixed++
  }
  const key = `${rule.who}|${text}|${fixed - vars}|${(rule.if ?? []).length}`
  const list = groups.get(key) ?? []
  list.push(rule.id)
  groups.set(key, list)
}

/** 两个条件是“X”和“not X”的关系：它们不可能同时满足，两条规则不会抢。 */
const factKey = condition => {
  if (condition.fact !== undefined) {
    return { key: 'fact', text: String(condition.fact), implied: impliedStageRanges(condition) }
  }
  if (condition.remembers !== undefined) return { key: 'remembers', text: String(condition.remembers) }
  if (condition.not_remembers !== undefined) return { key: 'remembers', text: String(condition.not_remembers) }
  if (condition.compare !== undefined) {
    const range = compareRange(condition)
    return { key: `compare:${range?.key ?? condition.compare}`, text: `${condition.compare} ${condition.op ?? '='} ${condition.to}`, range }
  }
  return null
}

/** 只会有一个值的事实：同一个主语不可能同时是两种。 */
const SINGLE_VALUED = new Set(['stage', 'ending', 'at', 'holder'])

/** 把一条 compare 条件变成一个区间，方便判断两条条件是不是不可能同时成立。 */
function compareRange(condition) {
  if (!condition || condition.compare === undefined) return null
  const key = `${condition.compare}(${condition.of ?? ''})`
  const value = Number(condition.to)
  if (!Number.isFinite(value)) return null
  const op = condition.op ?? '='
  const range = { key, lo: -Infinity, hi: Infinity }
  if (op === '=') { range.lo = value; range.hi = value }
  else if (op === '>=') range.lo = value
  else if (op === '>') range.lo = value + 1
  else if (op === '<=') range.hi = value
  else if (op === '<') range.hi = value - 1
  else return null
  return range
}

/* eslint-disable no-unused-vars */
/** 每次跑都会重建：主线阶段名 → 序号，最后一段的序号。 */
function storyIndexes() {
  const stages = world.story?.stages ?? []
  return {
    byName: new Map(stages.map((stage, index) => [stage.id, index])),
    last: stages.length - 1,
  }
}

/**
 * 一条条件隐含的“主线走到第几段”。`ending(...)` 意味着主线已经在最后一段，
 * `stage(story:main, stage:castle)` 意味着就是那一段——这类蕴含不写出来，
 * 两个其实互斥的规则会被当成“抢同一个触发”。
 */
function impliedStageRanges(condition) {
  const { byName, last } = storyIndexes()
  const out = []
  if (condition.fact === undefined) return out
  const text = String(condition.fact).trim()
  if (text.startsWith('not ')) return out
  const stage = /^stage\(story:main,\s*stage:([\w-]+)\)$/.exec(text)
  const ending = /^ending\(\s*story:main\s*,/.exec(text)
  if (stage && byName.has(stage[1])) out.push({ key: 'stage_index(story:main)', lo: byName.get(stage[1]), hi: byName.get(stage[1]) })
  if (ending) out.push({ key: 'stage_index(story:main)', lo: last, hi: last })
  return out
}

function exclusive(a, b) {
  const A = (a.if ?? []).map(factKey).filter(Boolean)
  const B = (b.if ?? []).map(factKey).filter(Boolean)
  const rangesOf = (conditions, item) => [
    ...(item.range ? [item.range] : []),
    ...(item.implied ?? []),
  ]
  for (const x of A) {
    for (const y of B) {
      // 同一个数上的两个区间不重叠（stage_index >= 1 和 stage_index = 0）：不可能同时成立。
      for (const left of rangesOf(A, x)) {
        for (const right of rangesOf(B, y)) {
          if (left.key === right.key && (left.hi < right.lo || right.hi < left.lo)) return true
        }
      }
      if (x.key !== y.key) continue
      const xs = x.text.startsWith('not ')
      const ys = y.text.startsWith('not ')
      const xb = xs ? x.text.slice(4) : x.text
      const yb = ys ? y.text.slice(4) : y.text
      if (xb === yb && xs !== ys) return true
      // 同一个只会有一个值的事实，两个不同的值：也不可能同时成立
      // （story 里的 stage / ending，以及 at / holder）。
      const parse = text => {
        const match = /^([\w-]+)\(([^,]+),\s*(.+)\)$/.exec(text.trim())
        return match ? { name: match[1], subject: match[2].trim(), value: match[3].trim() } : null
      }
      const px = parse(xb)
      const py = parse(yb)
      if (px && py && !xs && !ys && px.name === py.name && SINGLE_VALUED.has(px.name)
        && px.subject === py.subject && px.value !== py.value) return true
    }
  }
  return false
}

const hasSideEffect = rule => (rule?.then ?? []).some(effect => effect.do !== undefined || effect.now !== undefined || effect.add !== undefined)

// 条件里有没有“阶段/结局”这种时间闸门：一条有、一条没有，通常是“主线到某一段才说”和
// “早期也能说”的分层，不是抢——按层意来看不该报（a1 的判据）。
const stageGate = rule => {
  const list = Array.isArray(rule?.if) ? rule.if : rule?.if ? [rule.if] : []
  return list.some(condition => {
    if (condition.compare === 'stage_index' || condition.compare === 'stage') return true
    const fact = String(condition.fact ?? '')
    return /^stage\(|^ending\(|^not stage\(/.test(fact)
  })
}

for (const [, ids] of groups) {
  if (ids.length < 2) continue
  const rules = ids.map(id => rulesById.get(id))
  // 两两互斥的话就不算抢。
  const allExclusive = rules.every((a, i) => rules.slice(i + 1).every(b => exclusive(a, b)))
  if (allExclusive) continue
  // 指出“跟别人都不互斥”的那几条：它们才是真正会跟人撞的。
  const loose = rules.filter((a, i) => rules.some((b, j) => i !== j && !exclusive(a, b))).map(rule => rule.id)
  // 同一个触发、两条都没有条件：两条永远同时成立，后一条一定说不到——这不是“可能的撞车”，是死规则。
  const allUnconditional = rules.every(rule => (rule.if ?? []).length === 0)
  if (allUnconditional && rules.length > 1) {
    problem(`这几条挂在同一个触发上、都没有条件，谁在后面谁永远说不到（同一句话只能被一条规则说）：${ids.join('、')}`)
    continue
  }
  // 一组里有的规则改世界（do/now/add）、有的不改：不改的那条可能把改世界的那条顶掉，是真的会“不生效”。
  const effects = rules.map(hasSideEffect)
  const gates = rules.map(stageGate)
  if (gates.some(Boolean) && gates.some(value => !value)) continue
  if (effects.some(Boolean) && effects.some(value => !value)) {
    warn(`⚠ 这 ${ids.length} 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：${ids.join('、')}`)
    continue
  }
  const same = loose.length && loose.length < rules.length
    ? `（其中 ${loose.join('、')} 跟同组的其它规则不互斥）`
    : ''
  warn(`这 ${ids.length} 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）${same}：${ids.join('、')}`)
}

// ---- 4. 引擎认不出的条件写法 ----
const KNOWN_CONDITIONS = [
  /拿着$/, /拿着武器$/, /没锁$/, /锁着$/, /关着$/, /开着$/, /在打盹$/, /不在别人手上$/, /是值钱的东西$/, /是.*的钥匙$/,
]
function checkCondition(where, condition) {
  if (condition === undefined) return
  if (typeof condition === 'object' && condition !== null) {
    // any / all / not 是“把条件组合起来”，里面的每一条还要各自查。
    if (Array.isArray(condition.any ?? condition.all)) {
      for (const item of condition.any ?? condition.all) checkCondition(where, item)
      return
    }
    if (condition.not !== undefined) { checkCondition(where, condition.not); return }
    if (condition.fact === undefined && condition.compare === undefined) problem(`${where} 的条件写法不认识：${JSON.stringify(condition)}`)
    return
  }
  if (typeof condition !== 'string') return
  const text = condition.replace(/\$\w+/g, '').trim()
  if (/^\w+\(/.test(text) || text.startsWith('not ')) return
  if (KNOWN_CONDITIONS.some(pattern => pattern.test(text))) return
  problem(`${where} 的条件「${condition}」引擎认不出，会被当成“永远满足”`)
}
for (const [trait, definition] of Object.entries(world.behaviors.traits ?? {})) {
  for (const entry of definition.menu ?? []) checkCondition(`性质 ${trait} 的「${entry.label}」的 shown_when`, entry.shown_when)
}
for (const [name, action] of Object.entries(actions)) {
  for (const need of action.needs ?? []) checkCondition(`动作 ${name} 的 needs`, need)
  for (const extra of action.check?.bonus ?? []) checkCondition(`动作 ${name} 的 check.bonus`, extra.when)
}
for (const [id, list] of Object.entries(encounters)) {
  for (const strategy of list ?? []) {
    checkCondition(`${id} 的「${strategy.label ?? '?'}」的 shown_when`, strategy.shown_when)
    for (const extra of strategy.check?.bonus ?? []) checkCondition(`${id} 的「${strategy.label ?? '?'}」的 bonus`, extra.when)
  }
}
for (const [id, place] of Object.entries(world.data.locations ?? {})) {
  for (const [direction, raw] of Object.entries(place.exits ?? {})) {
    if (raw && typeof raw === 'object' && raw.gate !== undefined && raw.blocked === undefined) {
      problem(`${id} 往 ${direction} 的出口有条件，但没写 blocked（过不去时玩家会看到默认的一句）`)
    }
    if (raw && typeof raw === 'object') checkCondition(`${id} 往 ${direction} 的 gate`, raw.gate)
  }
}

// ---- 5. 数据字段的写法（写错了不会报错，只会悄悄不生效） ----
const DESC_KEYS = new Set(['first', 'after', 'history', 'night', 'night_default'])

// ---- desc.night：写了就得和白天不一样（一样就是死数据）----
{
  const dayState = createState(world, 1)
  const nightState = createState(world, 2)
  addFact(nightState, 'night(world)')
  // 先用一个假的地方空跑一遍：**这段检查只在有 desc.night 的时候才真的跑**，
  // 而“只在有数据时才跑”的检查等于没被验过——缺 import 这种事会一直潜伏到数据回来那天。
  const probe = { id: 'loc:__night_probe__', desc: { first: '白天', night: '夜里', after: '白天' } }
  if (descOf(nightState, probe) !== '夜里') problem('desc.night 的读取没接上（夜里读到的不是 night）')
  if (descOf(dayState, probe) !== '白天') problem('desc.night 影响到了白天')
  for (const place of world.places) {
    const desc = place.desc
    if (!desc || typeof desc !== 'object' || desc.night === undefined) continue
    const nightText = descOf(nightState, place)
    const dayText = descOf(dayState, place)
    if (!nightText) problem(`${place.id} 写了 desc.night，可夜里读到的是空的`)
    else if (nightText === dayText) problem(`${place.id} 的 desc.night 和白天一字不差——写了等于没写`)
  }
}
for (const [id, place] of Object.entries(world.data.locations ?? {})) {
  if (place.desc !== undefined && typeof place.desc !== 'string') {
    const keys = Object.keys(place.desc ?? {})
    for (const key of keys) if (!DESC_KEYS.has(key)) problem(`${id} 的 desc 里有不认识的字段「${key}」（认 first / after / history）`)
    for (const key of keys) if (typeof place.desc[key] !== 'string') problem(`${id} 的 desc.${key} 不是字符串`)
  }
  if (place.wait !== undefined) {
    const ok = typeof place.wait === 'string'
      || (Array.isArray(place.wait) && place.wait.every(item => typeof item === 'string'))
    if (!ok) problem(`${id} 的 wait 要么是一句话，要么是几句话组成的数组`)
  }
  for (const [direction, raw] of Object.entries(place.exits ?? {})) {
    if (typeof raw === 'object' && raw !== null && typeof raw.to !== 'string') problem(`${id} 往 ${direction} 的出口少了 to`)
  }
}
for (const [id, person] of Object.entries(world.data.characters ?? {})) {
  if (person.greeting !== undefined && typeof person.greeting !== 'string') problem(`${id} 的 greeting 不是一句话`)
  if (person.wander !== undefined) {
    if (!Array.isArray(person.wander) || person.wander.length < 2) problem(`${id} 的 wander 至少要有两个地方`)
    else for (const stop of person.wander) if (!world.things.has(stop)) problem(`${id} 的 wander 里「${stop}」不是世界里有的地方`)
  }
  if (person.wanderEvery !== undefined && !Number.isFinite(Number(person.wanderEvery))) problem(`${id} 的 wanderEvery 不是数`)
  if (person.at !== undefined && !world.things.has(person.at)) problem(`${id} 站在「${person.at}」，可那儿不存在`)
}
for (const [id, item] of Object.entries(world.data.items ?? {})) {
  if (item.at !== undefined && !world.things.has(item.at)) problem(`${id} 放在「${item.at}」，可那儿不存在`)
  if (item.holder !== undefined && !world.things.has(item.holder)) problem(`${id} 在「${item.holder}」手上，可这个人不存在`)
  if (item.fixed !== undefined && typeof item.fixed !== 'boolean') problem(`${id} 的 fixed 要是 true/false`)
}

// ---- 6. 从起点走得到吗（走不到的地方等于不存在） ----
{
  const start = whereIs(createState(world, 1), PLAYER)
  const locations = world.places.map(place => place.id)
  const placeOf = id => world.things.get(id)
  const gated = []
  // 第一遍：只走没有条件的出口；第二遍：当作所有出口都能走。
  const walk = (throughGates) => {
    const seen = new Set(start ? [start] : [])
    const queue = start ? [start] : []
    while (queue.length) {
      const here = queue.shift()
      for (const exit of exitList(placeOf(here))) {
        const to = exit.to
        if (!to || seen.has(to)) continue
        if (!throughGates && exit.gate) { gated.push({ from: here, exit }); continue }
        seen.add(to)
        queue.push(to)
      }
    }
    return seen
  }
  const open = walk(false)
  const all = walk(true)
  for (const id of locations) if (!all.has(id)) problem(`${id} 从起点根本没有路（连有条件的出口都走不到）`)
  for (const id of locations) {
    if (all.has(id) && !open.has(id)) {
      const doors = gated.filter(item => item.exit.to === id)
      const why = doors.map(item => `${placeOf(item.from)?.name ?? item.from} 往${item.exit.direction ?? '?'}`).join('、')
      warn(`${id} 只能通过有条件的出口到达（${why}），确认那条路玩家真有办法满足`)
    }
  }
}

// ---- 7. 走进去出不来 / 名字还没写中文 ----
{
  for (const place of world.places) {
    const exits = exitList(place)
    if (!exits.length) problem(`${place.id}（${world.name(place.id)}）没有任何出口——玩家走进去就再也出不来了`)
  }
  for (const thing of world.things.values()) {
    const label = world.name(thing.id)
    if (/[A-Za-z]/.test(label)) problem(`${thing.id} 还没有中文名（现在会显示成「${label}」，玩家看得见）`)
  }
}

// ---- 8. 主线：最后一段的 next_when 永远不会被读 ----
{
  const stages = world.story?.stages ?? []
  if (stages.length) {
    const last = stages[stages.length - 1]
    if ((last.next_when ?? []).length) {
      warn(`主线的最后一段（${last.id}）写了 ${(last.next_when ?? []).length} 条 next_when，但引擎只读“离开某一段”的条件，最后一程没有下一段——这几条永远不会被检查。要表达“进入最后一段”，把条件写到 ${stages[stages.length - 2]?.id ?? '前一段'} 的 next_when 里。`)
    }
    for (const stage of stages) {
      if (!(stage.next_when ?? []).length && stage !== last) warn(`主线的 ${stage.id} 没有 next_when：走到这一段就再也推不动了`)
    }
  }
}

// ---- 9. 规则里 `say`/`do`/`now` 用到的变量必须有人给值 ----
// 引擎对填不出来的变量是“静默处理”：`say` 整条丢掉、`do` 把变量替换成空串。
// 两种都不报错，玩家/世界只是悄悄少了点东西——所以在这里替规则作者拦一下。
{
  const vars = text => [...String(text ?? '').matchAll(/\$([A-Za-z_][A-Za-z0-9_]*)/g)].map(match => match[1])
  for (const rule of parts.rules ?? []) {
    if (!rule?.id) continue
    const bound = new Set(['self', 'speaker'])
    for (const name of vars(rule.when?.heard ?? rule.when?.saw ?? '')) bound.add(name)
    for (const condition of rule.if ?? []) {
      for (const name of vars(condition.fact ?? condition.remembers ?? condition.not_remembers ?? '')) bound.add(name)
    }
    const check = (where, value) => {
      for (const name of vars(value)) {
        if (bound.has(name)) continue
        problem(`${rule.id} 的 ${where} 用了 $${name}，可这条规则的 when/if 都没给它值——引擎会静默地把这句话丢掉（或者把变量换成空串）`)
      }
    }
    for (const effect of rule.then ?? []) {
      check('say', effect.say)
      check('say.to', effect.to)
      check('do', effect.do)
      check('now', effect.now)
      check('add.of', effect.of)
    }
  }
}

// ---- 10. 只撤不设：规则里 `now: "not X(...)"` 撤的那个谓词，全世界有没有地方设过 ----
// 只查这一半：反过来“设了没人撤”有一大堆天生单向的事实（ending、been、told_news……），
// 那样查会大面积误报，误报多了大家就开始忽略 lint 了。
{
  const nameOf = text => {
    const match = /^([\w-]+)\(/.exec(String(text ?? '').trim())
    return match ? match[1] : null
  }
  const setAnywhere = new Set([
    // 引擎自己会写的事实
    'at', 'holder', 'been', 'night', 'met', 'stage', 'ending', 'open', 'closed', 'blocking', 'asleep',
  ])
  for (const fact of world.data.facts ?? []) {
    const name = nameOf(String(fact).replace(/^not /, ''))
    if (name) setAnywhere.add(name)
  }
  const collectSets = effects => {
    for (const effect of effects ?? []) {
      if (effect.now !== undefined && !String(effect.now).startsWith('not ')) {
        const name = nameOf(effect.now)
        if (name) setAnywhere.add(name)
      }
      if (effect.changes) collectSets(effect.changes)
      if (effect.outcomes) for (const outcome of Object.values(effect.outcomes)) collectSets(outcome.changes)
      if (effect.set !== undefined) setAnywhere.add(effect.set)
    }
  }
  for (const rule of parts.rules ?? []) collectSets(rule.then)
  for (const definition of Object.values(world.behaviors.actions ?? {})) collectSets([definition])
  for (const list of Object.values(encounters)) for (const strategy of list) collectSets([strategy])
  for (const definition of Object.values(world.behaviors.traits ?? {})) collectSets([definition])

  const reported = new Set()
  for (const rule of parts.rules ?? []) {
    for (const effect of rule.then ?? []) {
      if (effect.now === undefined) continue
      const text = String(effect.now)
      if (!text.startsWith('not ')) continue
      const name = nameOf(text.slice(4))
      if (!name || setAnywhere.has(name) || reported.has(name)) continue
      reported.add(name)
      problem(`规则 ${rule.id} 要撤「${name}(...)」，可整个世界里没有任何地方设过它——这一句撤的是一个永远不存在的事实（多半是改过名或拼错了）`)
    }
  }
}

// ---- 11. 不会说话的角色写了“听见什么”的规则 ----
// `heard` 只在“有人跟他说一句话”时出现，而说话只有 person 能开——动物、睡着的人写了也永远不会跑。
{
  for (const rule of parts.rules ?? []) {
    if (rule.when?.heard === undefined) continue
    const who = String(rule.who ?? '')
    if (!who.startsWith('char:')) continue
    const thing = world.things.get(who)
    if (!thing) continue
    if ((thing.traits ?? []).includes('person')) continue
    warn(`规则 ${rule.id} 挂在 ${world.name(who)} 身上，它不会说话（没有 person）——这条“听见什么”的规则永远不会被触发`)
  }
}

// ---- 12. 同一格里两个出口通到同名的地方 ----
// 不一定是错（一大片田可以都叫“南野”），但玩家那一行会写成「北：南野　东：南野」，
// 所以汇总提一句，让写的人自己看一眼是不是有意的。
{
  const confused = []
  for (const place of world.places) {
    const seen = new Map()
    for (const exit of Object.values(place.exits ?? {})) {
      const to = typeof exit === 'string' ? exit : exit?.to
      if (!to) continue
      const label = world.name(to)
      seen.set(label, (seen.get(label) ?? 0) + 1)
    }
    const repeated = [...seen.entries()].filter(([, count]) => count > 1)
    if (repeated.length) confused.push(`${place.id}（${repeated.map(([label, count]) => `${label}×${count}`).join('、')}）`)
  }
  if (confused.length) {
    warn(`有 ${confused.length} 个地方的出口通到同名的地方，玩家那一行会重复同一个名字（是故意的就没事）：${confused.slice(0, 6).join('；')}${confused.length > 6 ? '……' : ''}`)
  }
}

// ---- 13. 说明和数据要对得上：README 里列的检查必须真的存在，checks/ 下的检查必须被列出来 ----
// 这一条是 a3 那条“story.json 的 holders 和实际 knows 对不上”的同一类：
// **写给下一个人看的说明，如果和事实漂了，下一个人会照它写出不生效的东西。**
{
  let readme = ''
  try {
    readme = readFileSync('README.md', 'utf8')
  } catch {
    problem('说明：读不到根目录的 README.md')
  }
  if (readme) {
    const listed = new Set([...readme.matchAll(/checks\/([\w-]+\.mjs)/g)].map(match => match[1]))
    const actual = readdirSync('checks').filter(name => name.endsWith('.mjs'))
    for (const name of actual) {
      if (!listed.has(name)) problem(`说明：checks/${name} 存在，但 README 的检查列表里没有它`)
    }
    for (const name of listed) {
      if (!actual.includes(name)) problem(`说明：README 的检查列表里写着 checks/${name}，但文件不存在`)
    }
  }
}

console.log(`内容自检：${Object.keys(world.data.locations ?? {}).length} 个地方、${Object.keys(world.data.characters ?? {}).length} 个角色、${Object.keys(world.data.items ?? {}).length} 件东西、${(parts.rules ?? []).length} 条规则、${Object.keys(encounters).length} 组敌人办法。`)
for (const text of problems) console.log(`- ${text}`)
for (const text of warnings) console.log(`  · ${text}`)
console.log(problems.length ? `${problems.length} 个问题、${warnings.length} 条提醒。` : `没有发现问题（${warnings.length} 条提醒）。`)
process.exitCode = problems.length ? 1 : 0
