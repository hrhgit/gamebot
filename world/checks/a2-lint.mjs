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

// ---- 1b. 同一件东西上两个选项叫同一个名字：玩家看不出该点哪个 ----
// review r3 第 44 行「王后寝宫已把重复的窗外观察合为一项」就是这个。引擎按 `名字|动作` 去重，
// 名字一样、动作不一样的两条会**都显示出来**——菜单里就出现两个一模一样的「打量」，点了效果不同。
// 水底石阶那三条「照着规矩做」是现成的例子（手里同时有骨头和骨哨时同屏两个）。
for (const [id] of world.things) {
  const seen = new Set()
  const byLabel = new Map()
  for (const trait of world.traits(id)) {
    for (const entry of world.behaviors.traits?.[trait]?.menu ?? []) {
      const key = `${entry.label}|${entry.does ?? entry.opens ?? entry.then}`
      if (seen.has(key)) continue
      seen.add(key)
      if (!byLabel.has(entry.label)) byLabel.set(entry.label, [])
      byLabel.get(entry.label).push(entry.does ?? entry.opens ?? entry.then ?? '?')
    }
  }
  for (const [label, kinds] of byLabel) {
    if (kinds.length > 1) problem(`「${label}」这个名字在同一件东西上出现了 ${kinds.length} 次（${world.name(id)} / ${kinds.join(' / ')}），玩家看不出该点哪个`)
  }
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
    // `?` 引擎算 0（不加不减）：它不是“写死的词”，见 engine/rules.mjs 的 specificity。
    else if (token !== '?') fixed++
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
    // 修法别靠调顺序（下一次编辑就打乱）：给“该赢的那条”补一条**真的成立**的条件，
    // 或者用 {@link at} 把在场钉住（b1 在湖线就是这么修的：老鸦讲那行小字加了第三条条件）。
    warn(`⚠ 这 ${ids.length} 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：${ids.join('、')}`
      + '。该赢的那条（一次性的、要落事实的）排在会重复的同类后面就会被永远挡住——别调顺序，给它补一条真实成立的条件（比如 at($self, 那一格)）')
    continue
  }
  const same = loose.length && loose.length < rules.length
    ? `（其中 ${loose.join('、')} 跟同组的其它规则不互斥）`
    : ''
  // 都“一样”的时候（都是改世界的、或都是一次性的）顺序就真的决定谁先——**两条一次性也会互相挡**：
  // b1 在湖线上撞到过（戒指回平石后他给名字 / 他讲那行划掉的字，两条都一次性、同分，看文件顺序）。
  // 所以这种分组不是“确认一下就行”，检查里要断言**每一件都出得来**，不是一件出来就算过。
  warn(`这 ${ids.length} 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）${same}：${ids.join('、')}`
    + '。都是同一类（都改世界 / 都是一次性）时，顺序就真决定谁先——**两条一次性也会互相挡**，检查里要断言每一件都出得来')
  // b6 踩过的第二个台阶：把“当场反应”改成 `saw` 也救不了同分——`saw` 只匹配当前拍，
  // 而同拍上条件更多的 `tick` 规则分数更高，会把它饿死。真正的解法是“一次性 tick 锁”。
  if (ids.length && parts.rules?.some(rule => rule.when?.saw !== undefined)) {
    sawHintUsed = true
  }
}

// 下面这些 `3x` 小节**按加入先后排列，编号不等于顺序**——每节都自己打印结论和分母，
// 所以顺序只影响读代码的人，不影响结果。新增一节就往下接一个字母，别插进中间重排（重排过一次，风险不值）。
// ---- 3m. 作者写了「怕什么／想要什么」的答案，玩家点默认选项却听不到（b3 实测的） ----
// b3 在 `castle_hall` 问塞维尔「你怕不怕」，菜单第一项是「直接问「什么」」——玩家第一眼看到、也会点的就是它。
// 可这一项发出去的是 `?`，而 `when` 里点死具体词（`{ask: fears($self, dread:loose_ends)}`）或用了 `$var` 的规则
// **匹配不上 `?`**（`?` 在 `when` 里算 0、`$var` 算 −1；点死具体词赢不了默认那一问——见 rules/README）。
// 于是那些句子一直藏在默认选项后面：作者以为写了，玩家点第一项听不到。
// **注意 `$var` 是能接住 `?` 的**（a1 那天纠正的方向反过来；b1 在湖心岛逐态验过）——只有点死具体词才真的匹配不上。
//
// 判据（纯结构，**只看支线文件**）：同一个 `who` + 同一问（fears / wants）上，支线里有点死具体词或 `$var` 的规则，
// **却没有一条支线自己的 `?` 版** → 报。
//
// **别把 `characters.json` 生成的 `voice_*_fear/wants` 算成“有 ? 版”**——我第一版就是那样，
// 于是全库 159 条答案全都“有 ? 版”，一条都不报：生成层那条 `?` 只说通用那句，作者写的那段仍然听不到。
{
  const answers = new Map() // 键 = who|kind → { specific: [], question: [] }
  const files = readdirSync(new URL('../rules/', import.meta.url)).filter(name => /^branch_/.test(name) && name.endsWith('.json'))
  for (const name of files) {
    const data = JSON.parse(readFileSync(new URL(`../rules/${name}`, import.meta.url), 'utf8'))
    for (const rule of (Array.isArray(data) ? data : (data.rules ?? []))) {
      const heard = String(rule.when?.heard ?? '')
      const match = heard.match(/^\{ask: (fears|wants)\((.+)\)\}$/)
      if (!match) continue
      if (typeof rule.who !== 'string' || !rule.who.startsWith('char:')) continue
      const key = `${rule.who}|${match[1]}`
      if (!answers.has(key)) answers.set(key, { specific: [], question: [] })
      const entry = answers.get(key)
      const arg = match[2].trim()
      // **`?` 和 `$变量` 都能接住默认那一问**（b1 在湖心岛逐态验过：`$var` 绑得住 `?`，
      // 而且 `when` 里写死 `char:X` 比生成物的 `$self` 多 1000 分）。
      // `$var` 的 −1 是**分数**，不是“匹配不上”。所以两种都算“有兜底”。
      if (/\?\s*$/.test(arg) || /\$[a-z_]+\s*$/.test(arg)) entry.question.push(rule.id)
      // 只有“点死了一个带冒号的词”（`dread:loose_ends`、`item:silver_ring`）才会在玩家点「什么」时匹配不上。
      else if (/\b[a-z_]+:[a-z_0-9]+/.test(arg)) entry.specific.push(rule.id)
    }
  }
  const total = [...answers.values()].reduce((sum, entry) => sum + entry.specific.length + entry.question.length, 0)
  const missing = []
  for (const [key, entry] of answers) {
    if (!entry.specific.length) continue
    if (entry.question.length) continue
    missing.push(`${key.split('|')[0]}（${entry.specific.slice(0, 3).join('、')}${entry.specific.length > 3 ? '…' : ''}）`)
  }
  if (!total) console.log('  · 3m 没扫到任何支线的 {ask: fears/wants} 答案——这个判据眼下是空的，别当成“都照顾到了”')
  else if (missing.length) console.log(`  · 3m（入池=${total} 条支线怕/想要答案）：${missing.length} 个人只有点死词的版本、支线里没有 ? 版，玩家点默认「什么」听不到——${missing.slice(0, 6).join('；')}${missing.length > 6 ? '…' : ''}`)
  else console.log(`  · 3m：${total} 条支线怕/想要答案里，点死具体词的都有支线自己的 ? 版`)
}

// ---- 3l. 生成的问答不读状态：`voice_*_fear` / `_wants` 有没有人按处境改口（b3 的第三类） ----
// b3 的现场：`rules/characters.json` 生成的 `voice_<角色>_fear/wants` 只读角色原来的 `fears`/`wants`，
// **不读世界**——佩尔在保田/卖田之后还会说「怕开春这些田归到别人名下」。
// 这不是哪个作者写错，而是生成层不读状态，所以它不会出现在任何分支的检查里。
//
// 判据（b3 的建议，**纯结构、不做语义判断**）：
// 「这个角色的 fear/wants 那一问，有没有一条**条件更多的规则**？」
//   有 → 作者已经按处境改过口；
//   没有 → 一定还是开局那句。
// 分母 = 有 `voice_*_fear` / `_wants` 的角色数。只列前几个名字 + 总数，当提醒用。
{
  const base = new Map() // 角色 → { kind, conditions }
  for (const rule of parts.rules ?? []) {
    if (typeof rule.id !== 'string' || !/^voice_.*_(fear|wants)$/.test(rule.id)) continue
    if (typeof rule.who !== 'string' || !rule.who.startsWith('char:')) continue
    const kind = rule.id.endsWith('_fear') ? 'fear' : 'wants'
    base.set(`${rule.who}|${kind}`, { who: rule.who, kind, conditions: (rule.if ?? []).length })
  }
  const covered = new Set()
  for (const rule of parts.rules ?? []) {
    if (typeof rule.who !== 'string' || !rule.who.startsWith('char:')) continue
    const heard = String(rule.when?.heard ?? '')
    const kind = /\{ask: fears\(/.test(heard) ? 'fear' : /\{ask: wants\(/.test(heard) ? 'wants' : null
    if (!kind) continue
    const entry = base.get(`${rule.who}|${kind}`)
    if (!entry) continue
    if ((rule.if ?? []).length > entry.conditions) covered.add(`${entry.who}|${entry.kind}`)
  }
  // 只报“支线真的在这人身上落过账”的那些：全库 47 个有 fear/wants 的人里，多数支线没碰过，
  // 报全 46 个等于没说。**收窄的判据是结构性的**：他的某个 `char:` 出现在 branch 文件落的某个事实里。
  const touched = new Set()
  for (const name of readdirSync(new URL('../rules/', import.meta.url)).filter(entry => /^branch_/.test(entry) && entry.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(new URL(`../rules/${name}`, import.meta.url), 'utf8'))
    for (const rule of (Array.isArray(data) ? data : (data.rules ?? []))) {
      for (const effect of rule.then ?? []) {
        const value = String(effect.now ?? effect.set ?? effect.add ?? '')
        for (const match of value.matchAll(/(char:[a-z_0-9]+)/g)) touched.add(match[1])
      }
    }
  }
  const missing = [...base.entries()]
    .filter(([key, entry]) => !covered.has(key) && touched.has(entry.who))
    .map(([, entry]) => entry.who)
  const unique = [...new Set(missing)]
  if (!base.size) console.log('  · 3l 没扫到任何 `voice_*_fear/wants`——这个判据眼下是空的，别当成“都改过了”')
  else if (unique.length) {
    // **这是一份“该去看一眼”的名单，不是问题数**（b3 拆过 15 个：10 个处境真变、5 个只是记账）。
    // 它已知会多报（`heard_about_*`/`spoke_about_*` 这种加法事实被当成“他变了”）
    // 和漏报（真变化落在 `player`/`$speaker` 上的，比如洛德“他给你作保”、玛尔塔“她知道巴托压了火”）。
    // 所以：**列出全部名字**，别加前缀过滤——`keeper_admitted(char:lake_keeper)` 名字像记账、其实是态度真变了。
    console.log(`  · 3l（待人工核的名单，不是问题数）：支线落过带 char: 事实的角色里，${unique.length} 个的 fear/wants 还是开局那句——${unique.join('、')}`)
    console.log('     已知多报：heard_about_*/spoke_about_* 这类“谁知道什么”的加法事实；已知漏报：变化落在 player/$speaker 上的（“他给你作保”“她知道他压了火”）')
  }
  else console.log('  · 3l：支线碰过的角色，fear/wants 都按处境改过了')
}

// ---- 3n. 说话的人自己在不在场（b8 的三处修复倒出来的判据；**提醒，不判错**） ----
// 3d 管的是“玩家在不在”，这一节管它的另一半：**把一句话归给一个人，有没有条件保证那个人在场**。
// 两类：
//   ① `who: char:X` + `tick` + 有台词，`if` 里既没有 `at(char:X, …)` 也没有 `at($self, …)`；
//   ② `who: loc:Y` + `tick` + 台词里出现「某人的名字：「」或「某人说」，`if` 里没有 `at(char:那个人, …)`。
// **两类都只能是提醒**（b8 定的，理由和“红 = 玩家还能不能到”一致：少一条 `at` 不会断路，
// 只会让声音从别处飘过来），而且反例合法：「他走了 / 他不在店里了」这种旁白本来就不该钉 `at($self)`，
// 纯风景的 `loc` tick 也不该有 `at(char:…)`。所以措辞写成问句，别写成判决——被当判决看，改的人会去凑条件。
{
  const names = new Map()
  for (const name of readdirSync(new URL('../data/world/', import.meta.url)).filter(entry => entry.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(new URL(`../data/world/${name}`, import.meta.url), 'utf8'))
    for (const [id, person] of Object.entries(data.characters ?? {})) if (person?.name) names.set(person.name, id)
  }
  let charPool = 0
  let locPool = 0
  const loose = []
  const attributed = []
  for (const rule of parts.rules ?? []) {
    if (!rule.when?.tick) continue
    if (!(rule.then ?? []).some(effect => effect?.say !== undefined)) continue
    const text = (rule.then ?? []).map(effect => String(effect?.text ?? '')).join(' ')
    const conditions = JSON.stringify(rule.if ?? [])
    if (typeof rule.who === 'string' && rule.who.startsWith('char:')) {
      charPool += 1
      // **看 `say` 归给谁，不看 `who` 是谁**（b8 的收紧）：`who` 只说明“这条规则是谁的时钟”，
      // 不说明“这句话是谁说的”。`{tell: at(player, …)}`/`{tell: at(loc:…)}` 是玩家/这一格的旁白，不用钉他在场；
      // 只有 `{tell: at($self, …)}` / `{tell: at(char:X, …)}` 这种“话从他这儿出”才要 `at` 条件。
      const addressed = (rule.then ?? [])
        .filter(effect => effect?.say !== undefined)
        .map(effect => String(effect.say ?? ''))
        .join(' ')
      const hisLine = addressed.includes('$self') || /at\(char:[a-z_0-9]+/.test(addressed)
      if (!hisLine) continue
      if (!conditions.includes(`at(${rule.who},`) && !conditions.includes('at($self,')) loose.push(rule.id)
    } else if (typeof rule.who === 'string' && rule.who.startsWith('loc:')) {
      locPool += 1
      const speaker = [...names.entries()].find(([personName]) => text.includes(`${personName}：「`) || text.includes(`${personName}说`))
      if (speaker && !conditions.includes(`at(${speaker[1]},`)) attributed.push(`${rule.id}（文字里有「${speaker[0]}」）`)
    }
  }
  if (loose.length) console.log(`  · 3n①：${charPool} 条「人 tick 着说话」的规则里，${loose.length} 条没钉自己在本格——要不要加「at(char:X, loc:…)」？${loose.slice(0, 5).join('、')}${loose.length > 5 ? '…' : ''}`)
  if (attributed.length) console.log(`  · 3n②：${locPool} 条「地方 tick 着说话」的规则里，${attributed.length} 条台词点了一个人的名、条件却没钉他在场——要不要加「at(char:X, …)」？${attributed.slice(0, 5).join('；')}`)
  if (!charPool && !locPool) console.log('  · 3n 没扫到任何「tick + 台词」的规则——这个判据眼下是空的，别当成“都钉住了”')
}

// ---- 3b. 同一个触发下谁赢：按引擎的真实分数排，不按“条件条数”猜 ----
// **同分是算出来的，不是“看起来差不多”**（a1 的判据）：具体度 = 写死的词数 − 变量数，`?` 算 0。
// 所以「两条都点名了一个人」不等于同分——总数相等才同分；而**写变量一定更不具体**（每个 −1），
// 反过来说：**想让自己输给更具体的手写规则时，用变量就是“让路”的工具**。
// 这一节的分组和 3c 的相等判断都按这个算；以前把 `?` 当成 fixed 算，带 `?` 的规则在我这儿分数偏高，
// 同分判断是错的（全库 255 条规则带 `?`，所以那不是小事）。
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
      // `?` 是“任何词”：引擎算它 **0**（不加不减），不是“写死的词”。
      // 这里以前把它算成 fixed，于是带 `?` 的规则在我这儿分数偏高，同分判断全错（a1 提醒的）。
      else if (token !== '?') fixed++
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

// ---- 3i. 入口钥匙挂在一个“会移动的人”身上（a3 的纠正之后重写的判据） ----
// 我先给错过一个判据：以为“小蒂不在场时会有一条兜底 `saw` 规则救场”——不会。
// **`saw`/`heard` 规则只对在场的人跑**，所以“某个人不在时会怎样”这件事，兜底规则救不了。
// 真正的风险形状是：**出口/菜单的钥匙由某个人设，而那条规则又要求这个人在某个地方**——
// 这个人一旦被别的支线挪走，钥匙就再也拿不到（除非还有别的来源）。
{
  const movable = new Set()
  for (const rule of parts.rules ?? []) {
    for (const effect of rule.then ?? []) {
      const value = String(effect.now ?? effect.set ?? '')
      const at = value.match(/^at\((char:[a-z0-9_]+),/)
      if (at) movable.add(at[1])
      if (/^move\(/.test(value) && String(rule.who).startsWith('char:')) movable.add(rule.who)
    }
  }
  // 钥匙从“出口的 gate”里取：`parts.places` 是不存在的键（loadAll 给的是 `parts.data.locations`），
  // 我第一版就是那样写的——它静默地扫到 0 条，然后这一节永远不响。
  const keys = new Set()
  for (const place of Object.values(parts.data?.locations ?? {})) {
    for (const raw of Object.values(place.exits ?? {})) {
      if (!raw || typeof raw === 'string') continue
      const text = typeof raw.gate === 'string' ? raw.gate : JSON.stringify(raw.gate ?? {})
      for (const part of text.match(/[a-z_]+(?:_player)?\(/g) ?? []) keys.add(part.replace(/\($/, ''))
    }
  }
  // **扫不到东西要说出来**：取法一改就会静默成 0，而 0 读起来像“没有风险”。
  if (!keys.size) console.log('  · 3i 没扫到任何出口钥匙——这个判据眼下是空的，别当成“没有风险”')
  const risky = []
  for (const rule of parts.rules ?? []) {
    if (!movable.has(rule.who)) continue
    const setsKey = (rule.then ?? []).some(effect => keys.has(String(effect.now ?? effect.set ?? '').replace(/\(.*$/, '')))
    if (!setsKey) continue
    const pinned = JSON.stringify(rule.if ?? []).includes('at($self, loc:')
    if (pinned) risky.push(`${rule.id}（${rule.who} 会走，钥匙又要求他站在那一格）`)
  }
  if (risky.length) {
    console.log('  · ⚠ 出口钥匙挂在“会移动的人 + 要求他在某格”上：' + risky.length + ' 条（' + risky.slice(0, 4).join('、') + '）')
  }
}

// ---- 3h. “台词说了凭据，事实没落”：全库的失记体检（b7 的第四类） ----
// b7 的试玩 45 撞到：玩家问格蕾塔「你最近在担心什么」，她答的是肉铺那条凭据的内容，
// 可那句话是 `voice_butcher_fear` 说的、不落任何事实；于是玩家问年志时听到的还是“空手”那条推回话。
// 这类规则毫不违规——3c/3e/3f 抓不到，`a1-facts` 也抓不到（连设都没设）。**只能靠“玩家听到的话”和“世界记下的事”对一遍。**
//
// 判据（按 b7 的建议，词表自动跟着内容长）：
//   1. 一条 `heard`/`saw` 规则，`then` 里只有台词（没有 now/add/do/set/lead）；
//   2. 台词 ≥ 30 字；
//   3. 台词和**某条 secret 的人话标签**有 ≥5 个字的公共片段（标签取自 `content/names.json`）；
//   4. 那条 secret 不是它自己 `when` 里问的那条（问 A 得到 B 才是失记；答自己问的那条是正常回答）；
//   5. 同一个 `who` + 同一个 `when` 上已经有“会记账”的规则接住了 → 跳过（旧规则不用删，只要有人接住）。
// 只列、不判错：绝大多数答案本来就只是说话，要不要记账是内容侧的判断。
{
  let labels = []
  try {
    const names = JSON.parse(readFileSync(new URL('../content/names.json', import.meta.url), 'utf8'))?.names ?? {}
    labels = Object.entries(names)
      .filter(([key, value]) => key.startsWith('secret:') && typeof value === 'string' && value.length >= 5)
      .map(([key, value]) => ({ id: key, label: value, grams: new Set(Array.from({ length: value.length - 4 }, (_, i) => value.slice(i, i + 5))) }))
  } catch { /* 没有 names.json 就跳过这一节 */ }
  const effectsOf = rule => (rule.then ?? []).filter(effect => effect && (effect.now !== undefined || effect.add !== undefined || effect.do !== undefined || effect.set !== undefined || effect.lead !== undefined))
  const transcript = rule => (rule.then ?? []).map(effect => String(effect?.text ?? '')).join(' ')
  const triggerText = rule => String(rule.when?.heard ?? rule.when?.saw ?? '')
  const covered = new Map()
  for (const rule of parts.rules ?? []) {
    if (!effectsOf(rule).length) continue
    const key = `${rule.who}|${JSON.stringify(rule.when ?? {})}`
    covered.set(key, true)
  }
  const suspicious = []
  for (const rule of parts.rules ?? []) {
    const trigger = triggerText(rule)
    if (!trigger) continue
    if (effectsOf(rule).length) continue
    const said = transcript(rule)
    if (said.length < 30) continue
    const own = new Set([...trigger.matchAll(/(secret:[a-z_0-9]+)/g)].map(match => match[1]))
    const grams = new Set(Array.from({ length: Math.max(1, said.length - 4) }, (_, i) => said.slice(i, i + 5)))
    const hit = labels.find(entry => !own.has(entry.id) && [...entry.grams].some(gram => grams.has(gram)))
    if (!hit) continue
    // 被更强的规则接住时**要确认那条强规则也记了账**：强规则抢了回答、却没落通用事实，这个洞会静默消失
    // （b7 踩过：塞维尔的“怕什么”被谷仓那条高分规则接住，a1 给 47 条 fear 加的 `now` 永远轮不到）。
    // 判据：接住它的那些规则里，有没有一条在效果里点到这条 secret（或者点到同名事实）。
    const key = `${rule.who}|${JSON.stringify(rule.when ?? {})}`
    if (covered.has(key)) {
      const recorded = (parts.rules ?? []).some(other => other !== rule && other.who === rule.who
        && JSON.stringify(other.when ?? {}) === JSON.stringify(rule.when ?? {})
        && (other.then ?? []).some(effect => effect && String(effect.now ?? effect.set ?? effect.add ?? effect.do ?? '').includes(hit.id)))
      if (recorded) continue
      suspicious.push(`${rule.id}（说的像「${hit.label}」，但接住它的那条没记这件事）`)
      continue
    }
    suspicious.push(`${rule.id}（说的像「${hit.label}」）`)
  }
  if (suspicious.length) {
    console.log('  · 台词提到某条线索、却没记下“玩家听过”：' + suspicious.length + ' 条（' + suspicious.slice(0, 5).join('、') + (suspicious.length > 5 ? '…' : '') + '）')
  }
}

// ---- 3g. 「第二次点没有第二层」：只吐一句、不改世界，也没有闸门的菜单动作 ----
// 这一条 review 挑过好几次（「反复探身进舱口仍会描述同一截梯子」「祭坛暗格查空后复查还是空」）。
// 引擎对**重复观察**已经不收时间（同一句话 + 世界没变 → 这一拍不算数），但**字还是一样**。
// b1 的判据把这三种情况分清了，这条只抓最坏的那一种：
//   · 能用状态关掉的（菜单项有 `shown_when`）→ 不算问题；
//   · 改世界的（有 changes/check/outcomes）→ 每次结果本来就该不同；
//   · **既没有第二层、也没有闸门**（动作只吐一句台词、不给事实，菜单项也没有 `shown_when`）→ 列出来。
// 只列、不判错：要不要第二层是内容侧的判断。
{
  const gated = new Set()
  for (const definition of Object.values(world.behaviors.traits ?? {})) {
    for (const entry of definition.menu ?? []) {
      if (entry.does && entry.shown_when !== undefined) gated.add(entry.does)
    }
  }
  const dry = []
  for (const [name, action] of Object.entries(actions)) {
    if (!action?.text) continue
    if ((action.changes ?? []).length) continue
    if (action.check || action.outcomes || action.encounter || action.free) continue
    if (gated.has(name)) continue
    dry.push(name)
  }
  if (dry.length) {
    console.log('  · 「第二次点没有第二层」的菜单动作：' + dry.length + ' 个（只吐一句台词、不给事实、菜单项也没有 shown_when：' + dry.slice(0, 6).join('、') + (dry.length > 6 ? '…' : '') + '）')
  }
}

// ---- 3f. `saw` 等的那件事，全库没人发 ----
// 一条 `saw: "$who: plead_priest(on=?)"` 靠的是 behaviors 里某个动作的 `event` 或引擎自己发的事件名。
// 名字拼错一个字母（或者动作改名了），规则就静默死掉，而 `match --check` 只查语法、不查有没有人发。
{
  const emitted = new Set(['move', 'wait', 'look', 'read', 'listen', 'smell', 'weigh', 'push', 'pull', 'climb',
    'open', 'close', 'give', 'drop', 'take', 'pet', 'search', 'use', 'hit', 'hug', 'steal', 'wear', 'eat', 'drink',
    'count', 'measure_self', 'knock', 'rest'])
  for (const [name, action] of Object.entries(actions)) {
    emitted.add(name)
    const match = /:\s*([a-z_][a-z0-9_]*)\(/.exec(String(action?.event ?? ''))
    if (match) emitted.add(match[1])
  }
  const missing = []
  for (const rule of parts.rules ?? []) {
    const pattern = typeof rule.saw === 'string' ? rule.saw : ''
    const match = /^[$A-Za-z_][^:]*:\s*([a-z_][a-z0-9_]*)\(/.exec(pattern)
    if (!match) continue
    if (emitted.has(match[1])) continue
    missing.push(rule.id + '（' + match[1] + '）')
  }
  for (const text of missing.slice(0, 5)) problem(text + ' 的 saw 等的那件事，behaviors 和引擎里都没有人发——这条永远不响')
  if (missing.length > 5) problem('……同类还有 ' + (missing.length - 5) + ' 条（saw 等的事没人发）')
  if (!missing.length) console.log('  · saw 等的事都有人发：0 条死规则')
}

// ---- 3e. 菜单动作的 event 里 `on=$self` 永远匹配不上：$target 是“这一格/这一样东西”，不是“那个人” ----
// 一条地方上的菜单动作（trait 挂 `loc:…`），它的 `event` 里 `$target` 展开的是**这一格**：
// 「把村里这几天的事说给他听」发出的是 `player: tell_about_village(on=loc:chapel_altar)`。
// 谁要是写了 `who: char:old_priest` + `saw: "$who: tell_about_village(on=$self)"`，那条**永远不响**——
// $self 是神父，on= 是祭坛。a1 在试玩 36 后撞到过，以为是引擎没发 event（其实发了）。
// 判据：动作的 event 用了 `$target`、而它的所有菜单入口都挂在地方上 → `on=$self`/`at=$self` 的 saw 规则是死的。
{
  const owners = new Map() // 动作名 → 挂了它的东西的 kind
  for (const [name, action] of Object.entries(actions)) {
    if (!action?.event || !/\$target/.test(String(action.event))) continue
    owners.set(name, new Set())
  }
  for (const thing of world.things.values()) {
    for (const trait of world.traits(thing.id)) {
      for (const entry of world.behaviors.traits?.[trait]?.menu ?? []) {
        if (!entry.does || !owners.has(entry.does)) continue
        owners.get(entry.does).add(thing.kind)
      }
    }
  }
  const placeOnly = new Set([...owners.entries()].filter(([, kinds]) => kinds.size && !kinds.has('char') && !kinds.has('item')).map(([name]) => name))
  const dead = []
  for (const rule of parts.rules ?? []) {
    const pattern = typeof rule.saw === 'string' ? rule.saw : ''
    const match = /^\$[A-Za-z_][A-Za-z0-9_]*:\s*([a-z_][a-z0-9_]*)\(/.exec(pattern)
    if (!match) continue
    if (!/(?:on|at)=\$self\b/.test(pattern)) continue
    if (!placeOnly.has(match[1])) continue
    dead.push(rule.id)
  }
  for (const id of dead.slice(0, 5)) {
    problem(id + ' 的 saw 写成「on=$self」，可它等的那个动作只挂在地方上——event 里的 on= 是那一格（比如 loc:chapel_altar），不是这个人，这条永远不响')
  }
  if (dead.length > 5) problem('……同类还有 ' + (dead.length - 5) + ' 条（saw 用 on=$self，等的是地方动作）')
  if (!dead.length) console.log('  · saw 里用 on=$self 等“地方动作”的死规则：0 条')
}

// ---- 3d. 别人「在场说的话」，规则却没要求玩家在场 ----
// 一条挂在人物身上的 tick 规则里，`say` 是**这个人开口**——玩家不在他跟前就不该听见。
// 试玩 36 撞到的就是这一类：玩家在小礼拜堂请布兰开口，屏幕上插进一句
// 「洛恩：风向变了。洛德：变了就变了。站好。」（那两句属于银冠堡·外庭的背景音，21:00 一到就念，
// 不看玩家在哪儿）。判据很窄，只抓最容易错的那种：`who: char:…` + `when: {tick:true}` + `then` 里有 `say`，
// 而 `if` 和 `when` 里一条 `at(player, …)` 都没有。
{
  const stray = []
  for (const rule of parts.rules ?? []) {
    if (!rule.when?.tick) continue
    if (typeof rule.who !== 'string' || !/^char:/.test(rule.who)) continue
    if (!(rule.then ?? []).some(effect => effect?.say !== undefined)) continue
    const conditions = JSON.stringify(rule.if ?? []) + JSON.stringify(rule.when ?? {})
    if (/at\(player,/.test(conditions)) continue
    stray.push(rule.id)
  }
  for (const id of stray.slice(0, 6)) problem(id + ' 是“人开口”的 tick 规则，却没有要求玩家在场——玩家在别处也会听见（加 {fact: at(player, $place)} + {fact: at($self, $place)}：同一个 $place 会被绑定，人和玩家必须同处一格）')
  if (stray.length > 6) problem('……同类还有 ' + (stray.length - 6) + ' 条（tick + say + 没要求玩家在场）')
  if (!stray.length) console.log('  · 人开口的 tick 规则都要求了玩家在场：0 条漏')

  // “地方开口”的 tick 规则不用查在场：引擎每拍都把玩家脚下的这一格塞进 order
  // （engine/game.mjs:1584），所以 `who: loc:…` 的规则本来就只有站在那儿才跑。
  // 真正要查的是 `who: char:…` + 那个人标了 active——active 的人**在远处也会跑定时规则**（同处 1577–1580 行）。
}

// ---- 3c. 条件被“整块包含”的规则：前面那条永不失效 → 后面那条一个字也说不到 ----
// 比 3b 硬：3b 说的是“谁先赢看文件顺序”，这里说的是**后一条根本没有机会**。
// 判据：同 who、同触发、同分、前一条的条件是后一条条件的子集（后一条成立时前一条一定也成立），
// 而前一条**没有锁**（不是说完一次就自己让位的那种）——那后一条永远轮不到。
// 注意“子集”只说事实字符串完全一样的那种；条件写法不同（`any` 包着、比较式）不算，宁可漏报。
{
  const specificity = rule => {
    const text = rule.when?.heard ?? rule.when?.saw ?? ''
    if (typeof text !== 'string' || !text) return 0
    let fixed = 0
    let vars = 0
    for (const token of text.match(/\$[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*:[A-Za-z_][A-Za-z0-9_]*|\?/g) ?? []) {
      if (token.startsWith('$')) vars++
      // `?` 是“任何词”：引擎算它 **0**（不加不减），不是“写死的词”。
      // 这里以前把它算成 fixed，于是带 `?` 的规则在我这儿分数偏高，同分判断全错（a1 提醒的）。
      else if (token !== '?') fixed++
    }
    return fixed - vars
  }
  const scoreOf = rule => (typeof rule.who === 'string' && /^(char|loc|item):/.test(rule.who) ? 1000000 : 0)
    + specificity(rule) * 1000 + (rule.if ?? []).length
  const oneShot = rule => {
    const negated = new Set()
    for (const condition of rule.if ?? []) {
      const text = condition?.fact
      if (typeof text === 'string' && /^not /.test(text)) negated.add(text.replace(/^not /, '').split('(')[0])
    }
    return (rule.then ?? []).some(effect => {
      const value = effect?.now ?? effect?.set
      return typeof value === 'string' && negated.has(value.split('(')[0])
    })
  }
  const triggerKey = rule => JSON.stringify(Object.entries(rule.when ?? {}).sort(([left], [right]) => left.localeCompare(right)))
  const byTrigger = new Map()
  for (const rule of parts.rules ?? []) {
    const key = `${rule.who}|${triggerKey(rule)}`
    if (!byTrigger.has(key)) byTrigger.set(key, [])
    byTrigger.get(key).push(rule)
  }
  const buried = []
  const duplicates = []
  for (const [, list] of byTrigger) {
    if (list.length < 2) continue
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const first = list[i]
        const second = list[j]
        if (scoreOf(first) !== scoreOf(second)) continue
        if (oneShot(first)) continue // 说完一次就让位，后面那条只是等一拍，不是永远等
        const firstConditions = new Set((first.if ?? []).map(condition => JSON.stringify(condition)))
        const secondConditions = (second.if ?? []).map(condition => JSON.stringify(condition))
        if (!secondConditions.length) continue
        const covered = secondConditions.every(condition => firstConditions.has(condition))
        if (!covered) continue
        // 两样要分开报：**说的不是同一句话**的是真错（少了一个能区分的条件）；
        // 说的一模一样的是重复规则（删一条就行，不伤人）。
        const sameWords = JSON.stringify(first.then) === JSON.stringify(second.then)
        if (sameWords) duplicates.push(`${second.id} 与 ${first.id} 同触发、同条件、同一句话`)
        else buried.push(`${second.id} 的条件全在 ${first.id} 里、同分又排在后面，而 ${first.id} 没有锁——它说的那句话永远轮不到`)
      }
    }
  }
  for (const text of buried.slice(0, 6)) problem(text)
  if (buried.length > 6) problem(`……同类还有 ${buried.length - 6} 条（条件被前一条整块包含、前一条永不失效）`)
  if (duplicates.length) {
    // 只报数、不当缺陷：同一句话的重复规则不伤人（删一条即可），而且提醒只留 40 条，这里单独打出来才不会被挤掉。
    console.log(`  · 同触发、同条件、同一句话的重复规则：${duplicates.length} 对（删一条即可——${duplicates.slice(0, 3).map(text => text.split(' 与 ')[0]).join('、')}${duplicates.length > 3 ? '…' : ''}）`)
  }
  if (!buried.length && !duplicates.length) console.log('  · 条件被前一条整块包含、永远轮不到的规则：0 条')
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
const DESC_KEYS = new Set(['first', 'after', 'history', 'dusk', 'night', 'night_default'])

// ---- 4b. `say` 那个对象里再塞 now/do/add：台词出来了，世界没变 ----
// engine/rules.mjs 编 `then` 的时候，一条对象只认一种效果，看见 `say` 就 return 了；
// 同一个对象里跟着的 `now`/`do`/`add` 会被**悄悄丢掉**，`rules/match.mjs --check` 也看不出来。
// 表现是：话说得好好的，事实没设上，后面的规则永远等不到它——b8 报的正是这种“静默丢东西”。
// 要两样都要，就写成 `then` 里两条对象。
{
  const lost = []
  for (const rule of parts.rules ?? []) {
    for (const effect of rule.then ?? []) {
      if (!effect || typeof effect !== 'object') continue
      if (effect.say === undefined) continue
      const also = ['now', 'do', 'add', 'lead'].filter(key => effect[key] !== undefined)
      if (also.length) lost.push(`${rule.id}（say 里还夹着 ${also.join('/')}）`)
    }
  }
  if (lost.length) {
    problem(`\`say\` 的对象里夹了别的效果、会被引擎丢掉（拆成两条）：${lost.slice(0, 5).join('；')}${lost.length > 5 ? `……共 ${lost.length} 条` : ''}`)
  }
}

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
  const probe = { id: 'loc:__night_probe__', desc: { first: '白天', dusk: '傍晚', night: '夜里', after: '白天' } }
  nightState.numbers['hour(world)'] = 4
  if (descOf(nightState, probe) !== '夜里') problem('凌晨应该读取 desc.night')
  nightState.numbers['hour(world)'] = 20
  if (descOf(nightState, probe) !== '傍晚') problem('入夜交界应该读取 desc.dusk')
  nightState.numbers['hour(world)'] = 4
  if (descOf(dayState, probe) !== '白天') problem('夜景或暮景影响到了白天')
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
  const listed = new Set()
  for (const [path, pattern] of [
    ['README.md', /checks\/([\w-]+\.mjs)/g],
    ['checks/README.md', /^\| `([\w-]+\.mjs)` \|/gm],
  ]) {
    try {
      for (const match of readFileSync(path, 'utf8').matchAll(pattern)) listed.add(match[1])
    } catch {
      problem(`说明：读不到 ${path}`)
    }
  }
  if (listed.size) {
    const actual = readdirSync('checks').filter(name => name.endsWith('.mjs'))
    // 分身的检查（`b1-`、`b2-`…）是**临时的**：写支线时跟着长、合进来之前会改名或消失，
    // 逼它们同步 README 只会让人每轮删一次。合进主线之后再补说明（这里只提醒一次）。
    const forkCheck = name => /^b\d+-/.test(name)
    // 一次性探针（`zz-`、`tmp-`）不是一个“检查”，不该让整条 lint 变红：
    // 我自己今天就留过 `zz-gift.mjs`，b4 看到 a2-lint 退出 1，以为世界里出了问题。
    // 红 = 玩家还能不能到；一个探针文件到不了任何地方。所以只提醒，提醒里点名。
    const probeCheck = name => /^(zz|tmp)-/.test(name)
    for (const name of actual) {
      if (listed.has(name)) continue
      if (forkCheck(name)) { warn(`分身的检查 checks/${name} 还没写进 README（合进来时补上）`); continue }
      if (probeCheck(name)) { warn(`checks/${name} 看着是一次性探针：用完删掉，或者挪到 tools/`); continue }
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

// ---- 3j. 同一个角色/东西，被两条支线当成两种状态（b3 的候选诊断） ----
// b3 的现场：b7 的谷仓线落 `steward_lost_the_hall(char:steward)`（总管被架空），
// 而账线的「卖田」还挂在同一个 `char:steward` 上——于是「被架空的总管照样代管柳渡的田」。
// 静态能查的是一个更窄的形状：**两个 branch 文件都对同一个实体落了“状态事实”**，
// 而两边都没有 `not 对方的那个事实`——那就会叠加成一句读得通、但世界不成立的话。
// “听说过”类（`heard_*`/`told_*`/`echo`）是加法的，不算冲突。
{
  const additive = /^(heard|told|echo|saw|knows|you_|met)/
  const files = readdirSync(new URL('../rules/', import.meta.url)).filter(name => /^branch_/.test(name) && name.endsWith('.json'))
  const written = new Map() // 实体 → Map(文件 → Set(状态事实))
  const guardedFacts = new Set() // 被某条规则用 `not X` 关过的事实名
  for (const name of files) {
    const data = JSON.parse(readFileSync(new URL(`../rules/${name}`, import.meta.url), 'utf8'))
    const list = Array.isArray(data) ? data : (data.rules ?? [])
    for (const rule of list) {
      for (const effect of rule.then ?? []) {
        const value = String(effect.now ?? effect.set ?? effect.add ?? '')
        const match = value.match(/^([a-z_0-9]+)\((char|item):([a-z_0-9]+)/)
        if (!match) continue
        const [, fact, kind, id] = match
        if (additive.test(fact)) continue
        const entity = `${kind}:${id}`
        if (!written.has(entity)) written.set(entity, new Map())
        const perFile = written.get(entity)
        if (!perFile.has(name)) perFile.set(name, new Set())
        perFile.get(name).add(fact)
      }
      for (const match of JSON.stringify(rule.if ?? []).matchAll(/not ([a-z_0-9]+)\(/g)) guardedFacts.add(match[1])
    }
  }
  if (!files.length) console.log('  · 3j 没扫到任何 \`rules/branch_*.json\`——这个判据眼下是空的，别当成“没有冲突”')
  else {
    const clashes = []
    for (const [entity, perFile] of written) {
      if (perFile.size < 2) continue
      const facts = [...new Set([...perFile.values()].flatMap(set => [...set]))]
      for (let i = 0; i < facts.length; i++) {
        for (let j = i + 1; j < facts.length; j++) {
          if (guardedFacts.has(facts[i]) || guardedFacts.has(facts[j])) continue
          const owners = [...perFile.entries()].filter(([, set]) => set.has(facts[i]) || set.has(facts[j]))
          clashes.push(`${entity}：${facts[i]} 与 ${facts[j]}（${owners.map(([file]) => file).join(' / ')}）`)
        }
      }
    }
    // 分母要写清**入池门槛**：3j 是“被两条以上支线落过”（≥2 个文件）才入池。
    const shared = [...written.values()].filter(perFile => perFile.size >= 2).length
    if (clashes.length) {
      console.log('  · ⚠ 3j（入池=被 ≥2 个 branch 文件落过状态事实）：' + shared + ' 个入池，其中 ' + clashes.length + ' 处冲突（两边都没写 not）：' + clashes.slice(0, 4).join('；'))
    } else {
      if (shared) console.log('  · 3j（入池=被 ≥2 个 branch 文件落过状态事实）：' + shared + ' 个入池，0 处冲突（都写了 not）')
    }
  }
}

// ---- 3k. 位置类：会被搬走的人，有没有别的文件用 `tick` 规则却不看他在哪儿（b3 的补充） ----
// 和 3j 同族但不合并：状态冲突补 `not 那个事实`，位置冲突补 `at`——并成一条就说不清“补哪个”。
// 判据：收集所有 `now: at(char:X, loc:Y)`（谁被搬过）；对每个被搬的实体，找**别的文件**里
// `who: 那个人` + `when: tick` + `if` 里没有 `at(那个人, …)` 的规则——那种规则会在他被搬走之后照旧开口。
// **必须打分母**：被搬过的实体有几个、其中几个有这样的规则。
{
  const byFile = new Map() // 文件 → 规则列表
  for (const name of readdirSync(new URL('../rules/', import.meta.url)).filter(n => n.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(new URL(`../rules/${name}`, import.meta.url), 'utf8'))
    byFile.set(name, Array.isArray(data) ? data : (data.rules ?? []))
  }
  const moved = new Map() // 实体 → Set(搬它的文件)
  for (const [name, list] of byFile) {
    for (const rule of list) {
      for (const effect of rule.then ?? []) {
        const value = String(effect.now ?? effect.set ?? '')
        const match = value.match(/^at\(((?:char|item):[a-z_0-9]+), /)
        if (!match) continue
        if (!moved.has(match[1])) moved.set(match[1], new Set())
        moved.get(match[1]).add(name)
      }
    }
  }
  const risky = []
  for (const [entity, movers] of moved) {
    for (const [name, list] of byFile) {
      if (movers.has(name)) continue
      for (const rule of list) {
        if (rule.who !== entity) continue
        if (!rule.when?.tick) continue
        if (JSON.stringify(rule.if ?? []).includes(`at(${entity},`)) continue
        risky.push(`${rule.id}（${name}，${entity} 会被 ${[...movers].join('/')} 搬走）`)
      }
    }
  }
  // 分母同样写清**入池门槛**：3k 是“被任何一处 at() 搬过”（≥1 处）就入池，跨文件只是判据条件。
  const summary = `${moved.size} 个入池（≥1 处 at() 搬过），其中 ${risky.length} 个有跨文件的 tick 规则没看位置`
  if (!moved.size) console.log('  · 3k 没扫到任何被 at() 搬过的实体——这个判据眼下是空的，别当成“没有位置问题”')
  else if (risky.length) console.log('  · ⚠ ' + summary + '：' + risky.slice(0, 4).join('；'))
  else console.log('  · 3k：' + summary + '（现在是空的洞，不是不存在）')
}

console.log(`内容自检：${Object.keys(world.data.locations ?? {}).length} 个地方、${Object.keys(world.data.characters ?? {}).length} 个角色、${Object.keys(world.data.items ?? {}).length} 件东西、${(parts.rules ?? []).length} 条规则、${Object.keys(encounters).length} 组敌人办法。`)
for (const text of problems) console.log(`- ${text}`)
for (const text of warnings) console.log(`  · ${text}`)
console.log(problems.length ? `${problems.length} 个问题、${warnings.length} 条提醒。` : `没有发现问题（${warnings.length} 条提醒）。`)
process.exitCode = problems.length ? 1 : 0
