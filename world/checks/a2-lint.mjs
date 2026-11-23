// a2 的检查：内容里的“哑巴”和“打架”。
//
// 引擎不会替内容作者抱怨的东西，这里替他们抱怨：
//   1. 菜单指向了不存在的动作（玩家点了没反应）
//   2. 敌人的办法挂在不存在的角色上（永远点不到）
//   3. 两条规则的 when 一模一样、又一样具体、条件条数也一样（谁赢只看文件顺序，很容易踩）
//   4. shown_when / needs 写成了引擎认不出的说法（引擎会当成“永远满足”，条件等于没写）
//
// 退出码 0 表示没问题。

// 这条检查自己挂掉（变量名、空引用、逻辑错）的时候要说清楚：**是脚本坏了，不是世界坏了。**
// 退出码：0 = 都过了，1 = 世界坏了，2 = 检查自己坏了。
process.on('uncaughtException', error => {
  console.log('这条检查自己坏了（不是世界坏了）：' + (error?.message ?? error))
  console.log(String(error?.stack ?? '').split('\n').slice(0, 4).join('\n'))
  process.exit(2)
})
process.on('unhandledRejection', error => {
  console.log('这条检查自己坏了（不是世界坏了）：' + (error?.message ?? error))
  process.exit(2)
})

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { loadAll } from '../engine/load.mjs'
import { makeWorld, exitList, createState, whereIs, PLAYER, descOf, addFact } from '../engine/model.mjs'

// ---- 稿子正在写的那半秒：**不是世界坏了**（b2 报的：全库套件里这条会随机报 1 条或 4 条问题）----
// 别人正在写 json 时，读到的可能是写了一半的稿子；解析失败就是“还没写完”，不是结论。
// 判据：任何一份 json 读不出来 → 说清楚是哪一份、这次跳过，退出码 0。
const DRAFTS = ['content', 'data/world', 'rules', 'behaviors', 'grammar', 'numbers', 'story']
for (const directory of DRAFTS) {
  let names = []
  try { names = readdirSync(directory).filter(name => name.endsWith('.json')) } catch { continue }
  for (const name of names) {
    const file = `${directory}/${name}`
    try { JSON.parse(readFileSync(file, 'utf8')) } catch (error) {
      console.log(`稿子正在写（${file} 解析不了：${error.message.slice(0, 60)}）——这次跳过，不是世界坏了。`)
      process.exit(0)
    }
  }
}

const parts = await loadAll()
const world = makeWorld(parts)
const problems = []
let sawHintUsed = false
const warnings = []
const problem = text => { if (problems.length < 40) problems.push(text) }
// 只是“可能撞车”的提醒，不算错：同一个 when 上挂了条件数一样多的规则，谁赢看文件顺序。
const warn = text => { if (warnings.length < 40) warnings.push(text) }

const actions = world.behaviors.actions ?? {}
const encounters = world.behaviors.encounters ?? {}

// ---- 0. 稿子比世界新：`content/` 改了但没重建，检查读到的还是旧世界 ----
// a1 报过一次假红：我的地名审计看到「南街×5」，可 a3 改完名、重建之后世界已经 0 处重名——
// 我读到的旧快照。**content/ 是稿子，data/world/ 才是玩家看到的世界。**
{
  const newest = directory => {
    try {
      return readdirSync(directory, { withFileTypes: true })
        .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
        .map(entry => statSync(`${directory}/${entry.name}`).mtimeMs)
        .reduce((latest, value) => Math.max(latest, value), 0)
    } catch { return 0 }
  }
  const draft = newest('content')
  const built = newest('data/world')
  if (draft > built) {
    const behind = Math.round((draft - built) / 1000)
    warn(`content/ 的稿子比 data/world/ 新 ${behind} 秒——先跑 node content/build.mjs，不然检查读的是旧世界（这一条本身是提醒，不是错）`)
  }
}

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
  // b6 踩过的第二个台阶：把“当场反应”改成 `saw` 也救不了同分——`saw` 只匹配当前拍，
  // 而同拍上条件更多的 `tick` 规则分数更高，会把它饿死。真正的解法是“一次性 tick 锁”。
  if (ids.length && parts.rules?.some(rule => rule.when?.saw !== undefined)) {
    sawHintUsed = true
  }
}

// ---- 3b. 同一个触发下谁赢：按引擎的真实分数排，不按“条件条数”猜 ----
// 引擎的分数（`engine/rules.mjs:250`）：own×1000000 + specificity×1000 + 条件数。
// `specificity` 是从 `when` 的写法算的（fixed − vars）——**`when` 里点名一个人/一样东西值 1000，
// 而加一条条件只值 1。** 所以“给回声加一条条件”和“让竞争者让位”不是一个量级。
{
  const specificityOf = rule => {
    const text = rule.when?.heard ?? rule.when?.saw ?? ''
    if (typeof text !== 'string' || !text) return 0
    let fixed = 0
    let vars = 0
    for (const token of text.match(/\$[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*:[A-Za-z_][A-Za-z0-9_]*|\?/g) ?? []) {
      if (token.startsWith('$')) vars++
      else fixed++
    }
    return fixed - vars
  }
  const isOwn = rule => typeof rule.who === 'string' && /^(char|loc|item):/.test(rule.who)
  const scoreOf = rule => (isOwn(rule) ? 1000000 : 0) + specificityOf(rule) * 1000 + (rule.if ?? []).length
  // “锁”：它自己设的那个事实，也正是它 if 里用 `not` 要求的那个——说过一次就不再成立，会自己让位。
  const lockOf = rule => {
    const negated = new Set()
    for (const condition of rule.if ?? []) {
      const text = condition?.fact
      if (typeof text === 'string' && /^not /.test(text)) negated.add(text.replace(/^not /, '').split('(')[0])
    }
    for (const effect of rule.then ?? []) {
      const value = effect?.now ?? effect?.set
      if (typeof value === 'string' && negated.has(value.split('(')[0])) return true
    }
    return false
  }
  const groups = new Map()
  const allRules = parts.rules ?? []
  allRules.forEach((rule, order) => {
    const when = JSON.stringify(rule.when ?? {})
    if (!when || when === '{}') return
    const key = `${rule.who}|${when}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push({ rule, order, score: scoreOf(rule), conditions: (rule.if ?? []).length, lock: lockOf(rule) })
  })
  let permanent = 0
  for (const [, members] of groups) {
    if (members.length < 2) continue
    const sorted = [...members].sort((left, right) => right.score - left.score || left.order - right.order)
    const top = sorted[0]
    // 只有一种够硬：第一名是“0 条件 + 没有锁”——它永远成立、永远不让位，后面的人只会等。
    if (top.conditions !== 0 || top.lock) continue
    permanent += 1
    const tail = sorted.slice(1, 4).map(item => `${item.rule.id}（${item.score}）`).join('、')
    warn(`${top.rule.who} 的同一个触发被一条永不失效的规则占着：${top.rule.id}（${top.score}，0 条条件、没有锁）`
      + `——排在后面的只能等它不成立，而它永远成立：${tail}${sorted.length > 4 ? `…共 ${sorted.length} 条` : ''}`)
  }
  // “排第几”：同触发、同 who、分数不低于它、**而且还有锁没解**的规则有几条——
  // 一条规则要等到前面那些各说一次，才轮得到它。
  const queueReport = []
  for (const [key, members] of groups) {
    if (members.length < 2) continue
    for (const member of members) {
      const ahead = members.filter(other => other !== member
        && other.score >= member.score
        && (other.score > member.score || other.order < member.order)
        && !other.lock)
      if (ahead.length >= 3) {
        queueReport.push(`${member.rule.id}（${member.score}）前面还排着 ${ahead.length} 条没有锁的：${ahead.slice(0, 3).map(item => item.rule.id).join('、')}…`)
      }
    }
  }
  // 排队情况只报数、不当提醒：46 条里大部分是正常的闲聊规则，而“排第几”是给人查的工具，不是缺陷。
  if (queueReport.length) console.log(`  · 同一个触发下排在第 4 位之后的规则：${queueReport.length} 条（要等前面那些各说一次才轮到——${queueReport[0]}）`)
  if (permanent === 0) console.log(`  · 同一个触发被“0 条件 + 没有锁”的规则占着的：0 处`)
}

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

// ---- 在 A 地把本来在 B 的东西设到手上 ----
// 有的动作是“生产”（捧水、从灰里找信）——那不算；**有的是“挪”**，而挪的地方对不上，
// 就等于“能把别处的东西拿过来”。渡口那个例子里，女巫锅里的人骨能被“从泥里抽出来”抽回手上。
{
  const flagged = []
  for (const [name, action] of Object.entries(parts.behaviors?.actions ?? {})) {
    const needs = JSON.stringify(action.needs ?? [])
    const where = /"at\(player, ([a-z_:0-9]+)\)"/.exec(needs)?.[1] ?? null
    if (!where) continue
    for (const plan of Object.values(action.outcomes ?? {})) {
      for (const change of plan?.changes ?? []) {
        if (change?.set !== 'holder') continue
        const target = String(change.of ?? '')
        const thing = world.things.get(target)
        if (!thing || thing.kind !== 'item' || !thing.at || thing.at === where) continue
        if (needs.includes(target)) continue
        const line = `${name} 在${world.name(where)}把${world.name(target)}（本来在${world.name(thing.at)}）设到手上`
        if (!flagged.includes(line)) flagged.push(line)
      }
    }
  }
  if (flagged.length) {
    warn(`在别处把东西设到手上的动作：${flagged.length} 处（${flagged.slice(0, 3).join('；')}）`
      + '——是“生产”（捧水、从灰里找信）就没事；是“挪”的话，那样东西可能从别处被拿过来')
  }
}

// ---- 支线有没有“起因 / 经过 / 收场” ----
// 新 DIRECTION：“支线：至少是一段完整的剧情，有起因、经过、收场。”
// 设计稿在 `content/story.json` 的 side_quests 里；这里是进度表，不是判决书。
{
  let story = null
  try { story = JSON.parse(readFileSync('content/story.json', 'utf8')) } catch { story = null }
  if (story?.side_quests?.length) {
    const thin = story.side_quests.filter(quest => {
      const beats = quest.beats ?? {}
      return !(beats['起因'] && beats['经过'] && beats['收场'])
    })
    if (thin.length) {
      warn(`支线还没有起因/经过/收场：${thin.length}/${story.side_quests.length} 条（${thin.map(quest => quest.id).join('、')}）——新 DIRECTION 要“一段完整的剧情”`)
    }
  }
}

// ---- 兜底模板里把 `unknown` 当名字用：必须盖一句人话 ----
// `{answer: holder($thing, unknown)}` 渲染出来是“半截蜡烛在不知道手上”——通顺、荒谬、检查抓不到。
// 这类模板可以留着（变量还得从原来的模式里绑），**但必须有 text 盖住它**。
{
  const all = parts.rules ?? []
  let scanned = 0
  for (const rule of all) {
    for (const effect of rule.then ?? []) {
      const say = typeof effect.say === 'string' ? effect.say : ''
      if (!/\bunknown\b/.test(say)) continue
      scanned += 1
      const covered = typeof effect.text === 'string' && effect.text.trim()
      if (!covered) problem(`${rule.id} 的兜底模板把 unknown 当名字用（${say.slice(0, 40)}），却没有 text 盖住——玩家会读到“在不知道手上”这类话`)
    }
  }
  if (!scanned) warn('没有扫到任何把 unknown 当名字用的兜底模板——如果确实一条都没有，这条检查可以删了')
}

// ---- 失败/勉强档里的“直路标”：代价还没付，世界就先指了方向 ----
// 判据（a3 的）：世界给提示的直白程度，应该跟“玩家已经付了多少”成正比。
// 这里只找最露骨的那种——**直接说往哪个方向/那边还有路**。是故意的就没事，所以只提醒。
{
  const patterns = [/往[北南东西]/, /那边/, /另一条路/, /好像有/, /还有一条/]
  const found = []
  for (const [name, action] of Object.entries(parts.behaviors?.actions ?? {})) {
    for (const [outcome, plan] of Object.entries(action.outcomes ?? {})) {
      if (outcome === 'success') continue
      const text = String(plan?.text ?? '')
      if (!patterns.some(pattern => pattern.test(text))) continue
      found.push(`${name}/${outcome}`)
    }
  }
  if (found.length) {
    warn(`失败/勉强档里直接指了方向的句子：${found.length} 条（${found.slice(0, 6).join('、')}）——是故意的就没事；不是的话，把方向换成感觉`)
  }
}

// ---- 玩家会原样看见的 Markdown：星号、井号、反引号 ----
// 游戏不渲染 Markdown。文本里的 `**强调**` 会连着星号一起念给玩家听（复核里已经撞过一次）。
{
  const markup = /\*\*|^#{1,6}\s|`/m
  const hits = []
  for (const [name, action] of Object.entries(parts.behaviors?.actions ?? {})) {
    for (const [outcome, plan] of Object.entries(action.outcomes ?? {})) {
      if (markup.test(String(plan?.text ?? ''))) hits.push(`${name}/${outcome}`)
    }
    if (markup.test(String(action.text ?? ''))) hits.push(`${name}.text`)
  }
  for (const [trait, definition] of Object.entries(parts.behaviors?.traits ?? {})) {
    for (const entry of definition.menu ?? []) if (markup.test(String(entry.text ?? ''))) hits.push(`${trait}「${entry.label ?? '?'}」`)
  }
  if (hits.length) warn(`玩家会看到 Markdown 记号（` + '`**`' + ` 之类）的文本：${hits.length} 处（${hits.slice(0, 6).join('、')}）——游戏不渲染 Markdown，星号会连着字一起念出来`)
}

// ---- 引擎不认的键：写在数据里，引擎看都不看 ----
// 这一族已经撞过三次：`{move}` 写过但没人读、动作上的 `shown_when` 写过但没人读、
// 还有更早的 `kind: "act"`。它们都不报错——只是安静地不生效。
{
  const ACTION_KEYS = new Set(['meaning', 'needs', 'changes', 'event', 'check', 'outcomes', 'shown_when', 'show', 'text', 'free', 'crossings', 'blocked_text'])
  const ENTRY_KEYS = new Set(['label', 'does', 'opens', 'then', 'shown_when', 'requires_text'])
  const STRATEGY_KEYS = new Set(['check', 'does', 'event', 'label', 'opens', 'outcomes', 'pick_trait', 'shown_when', 'then'])
  const scan = (where, node, known) => {
    for (const key of Object.keys(node ?? {})) {
      if (known.has(key)) continue
      warn(`${where} 上有引擎不认的键「${key}」——它不会生效（会不会是拼错了，或者该写在别的层？）`)
    }
  }
  for (const [name, action] of Object.entries(parts.behaviors?.actions ?? {})) scan(`动作 ${name}`, action, ACTION_KEYS)
  for (const [trait, definition] of Object.entries(parts.behaviors?.traits ?? {})) {
    for (const entry of definition?.menu ?? []) scan(`性质 ${trait} 的菜单项「${entry.label ?? '?'}」`, entry, ENTRY_KEYS)
  }
  for (const [foe, list] of Object.entries(parts.behaviors?.encounters ?? {})) {
    for (const strategy of list ?? []) scan(`${foe} 的对付办法「${strategy.label ?? '?'}」`, strategy, STRATEGY_KEYS)
  }
}

// ---- 改世界的写法：引擎只认这几个键 ----
// 写了一个引擎不认识的键（比如以前没有的 `move`），文件合法、解析成功、检查全过，
// 而它什么也不做——**这就是“写了但不会发生”最典型的样子**。
{
  const KNOWN = new Set(['set', 'add', 'now', 'move', 'of', 'to', 'by', 'once'])
  const scan = (changes, where) => {
    for (const change of changes ?? []) {
      if (!change || typeof change !== 'object') continue
      const keys = Object.keys(change).filter(key => !KNOWN.has(key))
      if (keys.length) problem(`${where} 里有一个引擎不认识的改法「${keys.join('、')}」（认 set / add / now / move）`)
    }
  }
  for (const [name, action] of Object.entries(world.behaviors.actions ?? {})) {
    scan(action.changes, `动作 ${name}`)
    for (const [outcome, plan] of Object.entries(action.outcomes ?? {})) scan(plan?.changes, `动作 ${name} 的 ${outcome}`)
  }
  for (const [trait, definition] of Object.entries(world.behaviors.traits ?? {})) {
    for (const entry of definition?.menu ?? []) {
      scan(entry.changes, `性质 ${trait} 的菜单项「${entry.label}」`)
    }
  }
}

// ---- 闸门 + 唯一入口 + 判定失败会堵死 ----
// 一道闸门本身没错；错的是“它是通往那一格的唯一一条路，而且判定失败就再也进不去”。
//
// 判据是三步，缺一不可（a3 补了后两步，否则这条提醒会常年非空、退化成背景）：
//   1. 那一格是不是只有这一个入口；
//   2. 有没有别的动作能把人挪进去（`climb_wall` 的 `move` 就是一条路）；
//   3. 那道门的判定，**失败那一档还给不给开门**——“三档都放你进去”就不算死路。
{
  const edges = []
  for (const place of world.places) {
    for (const [direction, raw] of Object.entries(place.exits ?? {})) {
      const to = typeof raw === 'string' ? raw : raw?.to
      const gate = typeof raw === 'object' ? raw?.gate : null
      if (to) edges.push({ from: place.id, to, direction, gate })
    }
  }
  // 谁设了这个事实（按 outcome 分开），以及哪些动作能直接把人挪到某格。
  const setters = new Map()
  const noteSetter = (predicate, source) => {
    const list = setters.get(predicate) ?? []
    list.push(source)
    setters.set(predicate, list)
  }
  const movers = new Set()
  for (const [name, action] of Object.entries(world.behaviors.actions ?? {})) {
    for (const [outcome, plan] of Object.entries(action.outcomes ?? {})) {
      for (const change of plan?.changes ?? []) {
        if (typeof change?.move === 'string' && change.move.startsWith('loc:')) movers.add(change.move)
        const value = change?.now ?? change?.set
        if (typeof value === 'string' && !value.startsWith('not ')) noteSetter(value.split('(')[0], { by: name, outcome, check: Boolean(action.check) })
      }
    }
  }
  for (const file of readdirSync('rules').filter(name => name.endsWith('.json'))) {
    const json = JSON.parse(readFileSync(`rules/${file}`, 'utf8'))
    for (const rule of (Array.isArray(json) ? json : json.rules ?? [])) {
      for (const effect of rule.then ?? []) {
        const value = effect?.now ?? effect?.set
        if (typeof value === 'string' && !value.startsWith('not ')) noteSetter(value.split('(')[0], { by: rule.id ?? file, outcome: 'rule', check: false })
      }
    }
  }
  const start = world.start ?? world.places[0]?.id
  const reach = skip => {
    const seen = new Set([start])
    const queue = [start]
    while (queue.length) {
      const at = queue.shift()
      for (const edge of edges) {
        if (edge.from !== at) continue
        if (skip && edge.from === skip.from && edge.to === skip.to) continue
        if (seen.has(edge.to)) continue
        seen.add(edge.to)
        queue.push(edge.to)
      }
    }
    return seen
  }
  // 这一道门“失败了还进不进得去”：只要有一档（不含判定，或判定失败那档）能开，就不算死路。
  const failureStillOpens = gate => {
    const alternatives = Array.isArray(gate?.any) ? gate.any : [gate]
    const facts = alternatives
      .map(item => (typeof item === 'string' ? item : item?.fact))
      .filter(item => typeof item === 'string' && !item.startsWith('not '))
      .map(item => item.split('(')[0])
    if (!facts.length) return true // 拦人的写法看不懂（比如 not/比较），不当死路
    return facts.some(fact => (setters.get(fact) ?? []).some(setter => !setter.check || setter.outcome === 'failure' || setter.outcome === 'rule'))
  }
  for (const edge of edges.filter(item => item.gate)) {
    if (reach(edge).has(edge.to)) continue
    if (movers.has(edge.to)) continue
    if (failureStillOpens(edge.gate)) continue
    warn(`${world.name(edge.from)} 往${edge.direction}是进${world.name(edge.to)}的唯一一条路，而那道门判定失败之后就再也进不去了`)
  }
}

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
    // 分身的检查（`b1-`、`b2-`…）是**临时的**：写支线时跟着长、合进来之前会改名或消失，
    // 逼它们同步 README 只会让人每轮删一次。合进主线之后再补说明（这里只提醒一次）。
    const forkCheck = name => /^b\d+-/.test(name)
    for (const name of actual) {
      if (listed.has(name)) continue
      if (forkCheck(name)) { warn(`分身的检查 checks/${name} 还没写进 README（合进来时补上）`); continue }
      problem(`说明：checks/${name} 存在，但 README 的检查列表里没有它`)
    }
    for (const name of listed) {
      if (!actual.includes(name)) problem(`说明：README 的检查列表里写着 checks/${name}，但文件不存在`)
    }
  }
}

// ---- 14. 无上限的计时器：同一拍、同一个人只有一条规则生效 ----
// a3 报的形状（a3-213）：`wal_keeps_counting_the_days` 每拍给 `wal_watch` 加一，
// 而 `the_men_come_for_him` 也在等 `wal_watch >= 8`——两条都是这个人的 tick 规则。
// 计时那条如果**没有「到几就停」的上限**，它就一直是候选里分最高的一条，等它到数的那条永远轮不到。
// 判据：**一条 tick 规则同时读和写同一个计数、且没有 `< N` / `<= N` 的上限，而同一个人的另一条规则在等这个计数**。
{
  const all = parts.rules ?? []
  const ticked = all.filter(rule => rule.when?.tick === true)
  const counterOf = rule => {
    const names = new Set()
    for (const condition of rule.if ?? []) {
      if (typeof condition?.compare === 'string') names.add(condition.compare)
      const fact = typeof condition?.fact === 'string' ? /^([A-Za-z_][\w]*)\(/.exec(condition.fact) : null
      if (fact) names.add(fact[1])
    }
    return names
  }
  const increases = rule => (rule.then ?? [])
    .flatMap(effect => [effect?.add].flat())
    .filter(value => typeof value === 'string')
  const hasCeiling = (rule, name) => (rule.if ?? []).some(condition =>
    condition?.compare === name && ['<', '<='].includes(condition.op))
  const waiters = new Map()
  for (const rule of all) {
    for (const condition of rule.if ?? []) {
      if (typeof condition?.compare !== 'string' || typeof condition.to !== 'number') continue
      if (!['>', '>='].includes(condition.op)) continue
      const list = waiters.get(condition.compare) ?? []
      list.push(rule.id)
      waiters.set(condition.compare, list)
    }
  }
  const suspects = []
  for (const rule of ticked) {
    const reads = counterOf(rule)
    for (const name of increases(rule)) {
      if (!reads.has(name) || hasCeiling(rule, name)) continue
      const waiting = waiters.get(name) ?? []
      if (waiting.length) suspects.push({ rule, name, waiting })
    }
  }
  for (const { rule, name, waiting } of suspects) {
    warn(`计时器没有上限：${rule.id} 每一拍给 ${name} 加一，但没有「到几就停」的条件；同时有 ${waiting.length} 条规则在等 ${name} 到某个数（${waiting.slice(0, 3).join('、')}）——同一拍同一个人只有一条规则生效，等它到数的那条可能永远轮不到。给计时器加一个上限（${name} < N）`)
  }
  if (!ticked.length) warn('没有扫到任何 tick 规则——如果确实一条都没有，这一条可以删了')
  else if (!suspects.length) console.log(`计时器：${ticked.length} 条 tick 规则，没有「读写同一个计数、又没有上限」的。`)
}

// ---- 15. 写成问句的菜单项：前提必须在场景里看得见（b2 的 player_reaction 三票） ----
// 菜单项写成**动作**（撞开、付过桥费、坐下），玩家不会觉得假；
// 写成一个**问题**就会——因为问题里藏着“你已经知道什么”。b2 的原话：
// 「如果一句话需要玩家已经知道某件事才说得出口，那它就不是玩家的话，是作者的话。」
// 机器判不了“前提看不看得见”，所以这里只**列出来**，让写的人自己对着场景看一遍。
{
  const list = []
  for (const [trait, definition] of Object.entries(parts.behaviors?.traits ?? {})) {
    for (const entry of definition.menu ?? []) {
      if (typeof entry.label === 'string' && /[？?]/.test(entry.label)) list.push(`${trait}｜${entry.label}`)
    }
  }
  if (list.length) {
    console.log(`写成问句的菜单项 ${list.length} 个——每一个都得让玩家在场景里看得见/听得见它的前提：${list.slice(0, 8).join('、')}${list.length > 8 ? '……' : ''}`)
  }
}

// ---- 16. 挂在东西/地方上、却用「他/她/它」的菜单项：先确认这一屏里看得见那个人 ----
// b6 的荒丘被三个“玩家”同时指出的就是这形状（「把它抱起来」的“它”、“问他这些横杠”的“他”）。
// 挂在人物 trait 上的菜单不用管（那个人就是这一屏的主体）；挂在东西/地方上的要自己确认。
{
  const where = new Map() // trait → 谁带着
  for (const [id, thing] of Object.entries({ ...(world.data.items ?? {}), ...(world.data.locations ?? {}) })) {
    for (const trait of thing.traits ?? []) {
      const list = where.get(trait) ?? []
      list.push(id)
      where.set(trait, list)
    }
  }
  const byCharacter = new Set()
  for (const thing of Object.values(world.data.characters ?? {})) for (const trait of thing.traits ?? []) byCharacter.add(trait)
  const list = []
  for (const [trait, definition] of Object.entries(parts.behaviors?.traits ?? {})) {
    if (byCharacter.has(trait)) continue
    const pronouns = (definition.menu ?? []).map(entry => String(entry.label ?? '')).filter(label => /[他她它]/.test(label))
    if (pronouns.length) list.push(`${trait}｜${pronouns.slice(0, 2).join('；')}`)
  }
  if (list.length) {
    console.log(`挂在东西/地方上、却用代词的菜单项 ${list.length} 处——点之前确认那个“他/它”在玩家这一屏里出现：${list.slice(0, 6).join('、')}${list.length > 6 ? '……' : ''}`)
  }
}

if (sawHintUsed) {
  console.log('同分规则里有 saw：saw 只匹配当前拍，同一个角色同一拍只能有一条规则生效，条件更多的 tick 规则分数更高、会把 saw 饿死。当场反应用一次性 tick 锁，别靠 saw。')
}
// ---- 17. 地方的字里不许写“会走动的人”（a3 的 `audit-place-texts` 同一条判据）----
// 人一离开，那段字就成了假话。要写“有人来过”，写**痕迹**（干的石板、压平的草、没倒的靴子）——
// a3 的原话：**姿势会走，痕迹留下来。**
{
  const wanderers = Object.entries(world.data.characters ?? {}).filter(([, person]) => person.wander)
  const hits = []
  for (const [id, place] of Object.entries(world.data.locations ?? {})) {
    // 只扫“此刻”的那几层：`first` / `then` / `night` / `text` / `wait`。
    // **`history` 不算**——「玛尔塔的男人在的时候」是过去的事，人走了它也仍然是真的。
    const desc = place.desc ?? {}
    const text = JSON.stringify({
      first: desc.first, then: desc.then, night: desc.night,
      text: place.text, wait: place.wait,
    })
    for (const [, person] of wanderers) {
      if (person.name && text.includes(person.name)) hits.push(`${place.name ?? id} 里写着「${person.name}」`)
    }
  }
  if (hits.length) {
    warn(`地方的字里写到了会走动的人 ${hits.length} 处（人一走，这段字就成假话）：${hits.slice(0, 4).join('；')}${hits.length > 4 ? '……' : ''}`)
  }
}

// ---- 18. 决定文件的标题要能被索引认（`## <谁>-<序号> 标题`）----
// 我自己踩过：在 `records/decisions/a2.md` 里写了一个日期标题，
// 索引里就看不到它，别人也没法用编号引用。**记录没编号＝没写。**
{
  let names = []
  try { names = readdirSync('records/decisions').filter(name => name.endsWith('.md')) } catch { names = [] }
  for (const name of names) {
    const writer = name.replace(/\.md$/, '')
    let lines = []
    try { lines = readFileSync(`records/decisions/${name}`, 'utf8').split('\n') } catch { continue }
    const pattern = new RegExp(`^## ${writer}-\\d+ `)
    for (const line of lines) {
      if (!/^## /.test(line) || pattern.test(line)) continue
      warn(`records/decisions/${name} 里有一个标题不是「## ${writer}-序号 标题」：${line.slice(0, 40)}——索引会漏掉它`)
    }
  }
}

// ---- 19. 门/动作的 blocked 文案里写下的「你可以……」，必须是玩家这一屏真能点的东西 ----
// a3 的原话：**`blocked` 里写下的每一个“你可以……”，都必须是玩家这一屏真能点的东西。**
// 东岸那条就写过「要么自己下水，要么等守湖人过来」，可东岸没有下水、守湖人也不会来——两句话都是空头支票。
// 机器判不了“那个动作这一屏有没有”，所以这里只**列出来**，让写的人对着屏幕点一遍。
{
  const hits = []
  for (const [id, place] of Object.entries(world.data.locations ?? {})) {
    for (const [dir, exit] of Object.entries(place.exits ?? {})) {
      const gate = typeof exit === 'object' ? exit?.gate : null
      const text = typeof gate === 'string' ? gate : gate?.blocked_text ?? gate?.text ?? ''
      if (/要么|你可以|你自己|等你/.test(String(text))) hits.push(`${place.name ?? id}（${dir}）：「${String(text).slice(0, 30)}…」`)
    }
  }
  for (const [name, action] of Object.entries(parts.behaviors?.actions ?? {})) {
    const text = action?.blocked_text
    if (/要么|你可以|你自己/.test(String(text ?? ''))) hits.push(`动作 ${name}：「${String(text).slice(0, 30)}…」`)
  }
  if (hits.length) {
    console.log(`门/动作的 blocked 文案里写了“你可以…”，共 ${hits.length} 处——去那一屏点一遍，确认那个动作真能点：${hits.slice(0, 5).join('；')}${hits.length > 5 ? '……' : ''}`)
  }
}

// ---- 20. `after`/`then` 层里写下的“时间经过”，要和世界的时间对得上 ----
// `after` 层是“第二次来”才显示的，可玩家可能两分钟前刚出去又进来。
// 大厅那句「站了很久，杯里的酒已经温了」就是在这里露馅的（review r2 点过一次）。
// 机器判不了“隔了多久”，所以这里只**列出来**，让写的人对一下那一层会不会在几分钟内触发。
{
  const list = []
  for (const [id, place] of Object.entries(world.data.locations ?? {})) {
    for (const layer of ['after', 'then']) {
      const text = place.desc?.[layer]
      if (typeof text !== 'string') continue
      if (/很久|已经|上次|过了|一直/.test(text)) list.push(`${place.name ?? id}.${layer}`)
    }
  }
  if (list.length) {
    console.log(`\`after\`/\`then\` 层里写了“时间经过”的地方 ${list.length} 处——确认玩家两分钟前刚走又回来时，这些话还成立：${list.slice(0, 6).join('、')}${list.length > 6 ? '……' : ''}`)
  }
}

// ---- 21. 没有人的地方，动作里却对「他/她」说话 ----
// 第 7 次试玩：大教堂·门前「人 · 无」，菜单却有「跟门房说一声」，点了是「他听完，把横杆抬起来一半……」——
// 玩家不知道在对谁说话。判据：**描述和台词里的每个动词，都得有对应的能力；没有能力，那句别出现。**
// 这条只扫“这一格此刻没人”的地方（有人在场时「他」有指代），所以噪声很小。
{
  const peopleAt = new Map()
  for (const person of Object.values(world.data.characters ?? {})) {
    if (!person.at) continue
    const list = peopleAt.get(person.at) ?? []
    list.push(person.name)
    peopleAt.set(person.at, list)
  }
  const hits = []
  for (const [id, place] of Object.entries(world.data.locations ?? {})) {
    if ((peopleAt.get(id) ?? []).length) continue
    for (const trait of place.traits ?? []) {
      for (const entry of parts.behaviors?.traits?.[trait]?.menu ?? []) {
        const action = entry.does ? parts.behaviors.actions?.[entry.does] : null
        const texts = [action?.text, ...Object.values(action?.outcomes ?? {}).map(plan => plan?.text)]
          .filter(text => typeof text === 'string' && /[他她]/.test(text))
        if (texts.length) hits.push(`${place.name ?? id}｜${entry.label}`)
      }
    }
  }
  if (hits.length) {
    warn(`没有人的地方、动作里却对「他/她」说话 ${hits.length} 处（玩家会问“我在跟谁说话”）：${hits.slice(0, 4).join('、')}${hits.length > 4 ? '……' : ''}`)
  }
}

// ---- 22. 同一个 tick owner 上，计数规则会把条件更少的“门槛规则”饿死 ----
// a1 撞到的那一类：数日子 5 条条件、收割 4 条（compare >= N）——`tick` 每拍同一个人只出一条，
// 条件多的计数永远赢，收割永远轮不到。判据只报“门槛条件更少、且计数器不是在门槛处停下”的。
// 修法：给门槛规则加不变量（压过计数），或者把计数在门槛处截住（`< N` 对 `>= N` 就是交棒，不算）。
{
  const tickRules = (parts.rules ?? []).filter(rule => rule.when?.tick === true)
  const byOwner = new Map()
  for (const rule of tickRules) {
    const list = byOwner.get(rule.who) ?? []
    list.push(rule)
    byOwner.set(rule.who, list)
  }
  const hits = []
  for (const [owner, list] of byOwner) {
    const counters = list.filter(rule => (rule.then ?? []).some(effect => effect?.add !== undefined))
    if (!counters.length) continue
    for (const rule of list) {
      if ((rule.then ?? []).some(effect => effect?.add !== undefined)) continue
      const gates = (rule.if ?? []).filter(cond => cond?.compare !== undefined && ['>', '>='].includes(String(cond.op)))
      for (const gate of gates) {
        for (const rival of counters) {
          if (!(rival.if ?? []).some(cond => cond?.compare === gate.compare)) continue
          const count = entry => (entry.if ?? []).length
          if (count(rule) > count(rival)) continue
          const cap = (rival.if ?? []).find(cond => cond?.compare === gate.compare && String(cond.op).includes('<'))
          if (cap && Number(cap.to) === Number(gate.to)) continue
          hits.push(`${rule.id}（${count(rule)} 条条件）在 ${owner} 的同一拍上会被 ${rival.id}（${count(rival)} 条条件）压住，门槛可能永远轮不到`)
        }
      }
    }
  }
  if (hits.length) {
    console.log(`\n同一拍上计数会把门槛饿死 ${hits.length} 处（提醒，不是错）：`)
    for (const line of [...new Set(hits)].slice(0, 8)) console.log(`  · ${line}`)
  }
}

console.log(`内容自检：${Object.keys(world.data.locations ?? {}).length} 个地方、${Object.keys(world.data.characters ?? {}).length} 个角色、${Object.keys(world.data.items ?? {}).length} 件东西、${(parts.rules ?? []).length} 条规则、${Object.keys(encounters).length} 组敌人办法。`)
for (const text of problems) console.log(`- ${text}`)
for (const text of warnings) console.log(`  · ${text}`)
console.log(problems.length ? `${problems.length} 个问题、${warnings.length} 条提醒。` : `没有发现问题（${warnings.length} 条提醒）。`)
process.exitCode = problems.length ? 1 : 0
