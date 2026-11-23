// 数值这一块的检查：属性、骰子、成长。
//
// 这个文件只做“数据层面”能判的事——它不去玩一局（那是 a2-play 的事），
// 它回答四个问题：
//
//   1. 每个要掷骰的动作，三档结果都有话说吗？（success / partial / failure 各有 text）
//   2. 属性、难度、加成的取值都在合法范围里吗？
//   3. 每一种属性都有涨的路吗？（没有的话，那条成长方向是死的）
//   4. 每一种属性都有“只看它”的门吗？（没有的话，涨了也没地方用）
//   5. 每种“属性 × 难度”的成功率大概多少？（a1 写关口时用这张表取数）
//
// 命令行：
//   node checks/a2-stats.mjs              跑一遍
//   node checks/a2-stats.mjs --odds       只打成功率表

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

import { readFileSync, readdirSync } from 'node:fs'
import { loadAll } from '../engine/load.mjs'
import { makeWorld } from '../engine/model.mjs'

const problems = []
const warnings = []
const problem = text => problems.push(text)
const warn = text => warnings.push(text)

const parts = await loadAll()
const world = makeWorld(parts)
const numbers = parts.numbers ?? {}
const attributes = Object.keys(numbers.attributes ?? {})
const range = numbers.attribute_range ?? { min: 0, max: 5 }
const diceCount = numbers.dice?.count ?? 2
const diceSides = numbers.dice?.sides ?? 6
const partialWithin = numbers.check?.partial_within ?? 2

if (!attributes.length) problem('numbers/base.json 里没有 attributes——数值这一块根本没配')

// ---- 1. 每个要掷骰的动作：三档都要有自己的话 ----
const actions = world.behaviors.actions ?? {}
const checkActions = Object.entries(actions).filter(([, action]) => action?.check)
let outcomeLines = 0
for (const [name, action] of checkActions) {
  const check = action.check
  if (!attributes.includes(check.attribute)) {
    problem(`${name} 的 check.attribute 是「${check.attribute}」，不在 ${attributes.join(' / ')} 里`)
  }
  const values = typeof check.difficulty === 'number'
    ? [check.difficulty]
    : Object.entries(check.difficulty ?? {}).filter(([, value]) => typeof value === 'number').map(([, value]) => value)
  if (!values.length) problem(`${name} 的 check.difficulty 既不是数、也不是按阶段的表`)
  for (const value of values) {
    if (value < 4 || value > 16) warn(`${name} 有一个难度是 ${value}，超出常见范围（4–16）`)
  }
  for (const outcome of ['success', 'partial', 'failure']) {
    const plan = action.outcomes?.[outcome]
    if (!plan) {
      problem(`${name} 有 check，但没有 outcomes.${outcome}——三档里缺一档，玩家会读到空话`)
      continue
    }
    const text = String(plan.text ?? '').trim()
    if (!text) problem(`${name} 的 outcomes.${outcome} 没有 text——这一档什么也不说`)
    else outcomeLines++
    const changes = plan.changes ?? []
    // 动作本身不写 changes，不等于世界没变：**接这条事件的规则可能改世界**
    // （比如 beg_queen 的勉强不改 changes，但 `queen_remembers_the_first_plea` 记下了「她答应再谈一次」）。
    // 判「只改字」要看整条路，不能只看 action.changes，否则会把人往「给动作硬塞一个 now」上逼。
    const reacted = (parts.rules ?? []).some(rule => {
      if (!String(JSON.stringify(rule.when ?? {})).includes(name)) return false
      return (rule.then ?? []).some(effect =>
        effect.now !== undefined || effect.add !== undefined || effect.do !== undefined || effect.set !== undefined)
    })
    if (outcome !== 'success' && changes.length === 0 && !reacted) {
      warn(`${name} 的 outcomes.${outcome} 只改字、不改世界——“成了但有代价”得真留下点什么`)
    }
  }
  for (const extra of check.bonus ?? []) {
    if (extra.add === undefined) problem(`${name} 的 bonus 里有一条没有 add`)
  }
}

// ---- 2. 成长的路：每种属性都得有来处 ----
const addSources = {}
const walk = (node, from) => {
  if (Array.isArray(node)) return node.forEach(item => walk(item, from))
  if (!node || typeof node !== 'object') return
  if (node.add !== undefined && node.of !== undefined) {
    const who = String(node.of)
    if (who === 'player' || who === '$player') {
      const key = String(node.add)
      addSources[key] ??= []
      addSources[key].push(from)
    }
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === 'add' || key === 'of') continue
    walk(value, from)
  }
}
const ruleFiles = readdirSync('rules').filter(name => name.endsWith('.json'))
for (const file of ruleFiles) {
  const json = JSON.parse(readFileSync(`rules/${file}`, 'utf8'))
  const rules = Array.isArray(json) ? json : json.rules ?? []
  for (const rule of rules) walk(rule, rule.id ?? file)
}
for (const [file, json] of Object.entries(parts.behaviors ?? {})) walk(json, file)

for (const attribute of attributes) {
  const sources = addSources[attribute] ?? []
  if (!sources.length) warn(`「${numbers.attributes[attribute]?.name ?? attribute}」没有任何增长来源——这条成长方向现在是死的`)
}

// ---- 3. 每种属性都得有自己的关口 ----
// 主人要“不同的成长方向走出不同的路”。最能说明这一点的，是**这道门只看这一样属性**——
// 力气大的撬得开，脑子灵的读得懂，会说话的劝得动：各走各的门，而不是同一道门看四项加总。
const gatesByAttribute = {}
for (const [name, action] of Object.entries(parts.behaviors?.actions ?? {})) {
  const check = action?.check
  if (!check?.attribute) continue
  gatesByAttribute[check.attribute] ??= []
  gatesByAttribute[check.attribute].push(name)
}
for (const attribute of attributes) {
  const gates = gatesByAttribute[attribute] ?? []
  if (!gates.length) {
    warn(`「${numbers.attributes[attribute]?.name ?? attribute}」没有一道只看它的门——这条成长方向涨了也没地方用`)
  }
}
if (Object.keys(gatesByAttribute).length) {
  console.log('只看一样属性的门：' + attributes
    .map(attribute => `${numbers.attributes[attribute]?.name ?? attribute} ${(gatesByAttribute[attribute] ?? []).length} 道`)
    .join('、'))
}

// ---- 4. 一道门有几种过法 ----
// 主人要“同一个关口有几种过法，各靠不同的属性、东西或人情”。
// 这里数的是**数据层面**有几种：出口的闸门写了几个 `any`，以及每个条件由几个动作能凑出来。
const setBy = {}
const collectSets = node => {
  if (Array.isArray(node)) return node.forEach(collectSets)
  if (!node || typeof node !== 'object') return
  for (const key of ['now', 'set']) {
    const value = node[key]
    if (typeof value === 'string' && !value.startsWith('not ')) {
      const predicate = value.split('(')[0]
      setBy[predicate] ??= new Set()
      if (collectSets.from) setBy[predicate].add(collectSets.from)
    }
  }
  for (const [, value] of Object.entries(node)) collectSets(value)
}
for (const [name, action] of Object.entries(parts.behaviors?.actions ?? {})) {
  collectSets.from = name
  collectSets(action)
}
collectSets.from = null
for (const file of ruleFiles) {
  const json = JSON.parse(readFileSync(`rules/${file}`, 'utf8'))
  for (const rule of (Array.isArray(json) ? json : json.rules ?? [])) {
    collectSets.from = `规则 ${rule.id ?? file}`
    collectSets(rule.then ?? [])
  }
}
collectSets.from = null

// “能把你挪过去”的动作也算一种过法：翻墙不是出口，是动作——玩家不区分“从门里走进去”和“翻墙进去”。
const movesTo = new Map()
for (const [name, action] of Object.entries(parts.behaviors?.actions ?? {})) {
  for (const outcome of Object.values(action.outcomes ?? {})) {
    for (const change of outcome?.changes ?? []) {
      if (typeof change?.move !== 'string') continue
      if (!change.move.startsWith('loc:')) continue
      const set = movesTo.get(change.move) ?? new Set()
      set.add(name)
      movesTo.set(change.move, set)
    }
  }
}

// 谁设了哪个事实（闸门的每一种过法最好都说得出是谁给的）。
const setters = new Map()
const noteSetter = (predicate, source, written) => {
  const list = setters.get(predicate) ?? []
  list.push({ by: source, written: String(written) })
  setters.set(predicate, list)
}
for (const [name, action] of Object.entries(parts.behaviors?.actions ?? {})) {
  for (const plan of Object.values(action?.outcomes ?? {})) {
    for (const change of plan?.changes ?? []) {
      const value = change?.now ?? change?.set
      if (typeof value === 'string' && !value.startsWith('not ')) noteSetter(value.split('(')[0], name, value)
    }
  }
}
for (const file of ruleFiles) {
  const json = JSON.parse(readFileSync(`rules/${file}`, 'utf8'))
  for (const rule of (Array.isArray(json) ? json : json.rules ?? [])) {
    for (const effect of rule.then ?? []) {
      const value = effect?.now ?? effect?.set
      if (typeof value === 'string' && !value.startsWith('not ')) noteSetter(value.split('(')[0], `规则 ${rule.id ?? file}`, value)
    }
  }
}

const gateReport = []
// 一个地方还有没有别的入口：有的话，这道门只有一种过法也没关系——玩家绕得过去。
const otherEntrances = new Map()
for (const place of world.places ?? []) {
  for (const [, exit] of Object.entries(place.exits ?? {})) {
    const to = typeof exit === 'string' ? exit : exit?.to
    if (!to) continue
    otherEntrances.set(to, (otherEntrances.get(to) ?? 0) + 1)
  }
}
for (const place of world.places ?? []) {
  for (const [direction, exit] of Object.entries(place.exits ?? {})) {
    const gate = typeof exit === 'string' ? null : exit?.gate
    if (!gate) continue
    const to = typeof exit === 'string' ? exit : exit?.to
    const alternatives = Array.isArray(gate?.any) ? gate.any : [gate]
    const named = []
    let aboutWorld = false
    for (const alternative of alternatives) {
      const fact = typeof alternative === 'string' ? alternative : alternative?.fact
      if (typeof fact !== 'string' || fact.startsWith('not ')) continue
      const predicate = fact.split('(')[0]
      // 时辰、天气这类“世界自己的状态”不是“过法”——等一等就到了，不靠玩家做什么。
      if (/^(night|day|hour|season)$/.test(predicate)) { aboutWorld = true; continue }
      named.push({ fact, producers: [...(setBy[predicate] ?? [])] })
    }
    const movers = [...(movesTo.get(to) ?? [])]
    if (!aboutWorld && named.length < 2) {
      const ways = (named[0]?.producers?.length ?? 0) + movers.length
      const entrances = otherEntrances.get(to) ?? 1
      if (ways <= 1 && entrances <= 1) {
        warn(`「${place.name ?? place.id}」往${direction}只有 ${ways} 种过法（${named[0]?.fact ?? '闸门写法很奇怪'}），`
          + '而那个地方也没有别的入口——主人要“同一个关口有几种过法”，这道门现在是一条独木桥')
      }
    }
    gateReport.push({
      place: place.name ?? place.id, direction, ways: named.map(item => item.fact), movers, aboutWorld,
      producers: named.map(item => {
        const literal = item.fact.match(/[a-z_]+:[a-z_0-9]+/)?.[0] ?? null
        const all = setters.get(item.fact.split('(')[0]) ?? []
        // 写法里是变量的（`knows($who, $secret)`）匹配不上具体 id——**那不能算“没人设”，那是“看不出来”**。
        // 宁可漏报，不要假阳：这一列要是把对的判成死的，下一个去查它的人会白花半天。
        const variableOnly = all.filter(setter => !/[a-z_]+:[a-z_0-9]+/.test(setter.written))
        const matching = literal ? all.filter(setter => setter.written.includes(literal)) : all
        return { fact: item.fact, by: [...new Set(matching.map(setter => setter.by))], variableOnly: variableOnly.length }
      }),
    })
  }
}
if (gateReport.length) {
  console.log('一道门有几种过法：' + gateReport.length + ' 处带闸门的出口')
  for (const gate of gateReport) {
    // 每个条件后面跟“谁设的”，最多列三个——这张表是给人看的，不是账单。
    const producerText = gate.producers?.length
      ? `［${gate.producers.map(item => {
        const names = item.by.length > 3 ? [...item.by.slice(0, 3), `等 ${item.by.length} 个`] : item.by
        // holder / at / open / locked 这些是引擎自带的动作设的（拿起、放下、开、锁），不是哪条内容规则。
        const engineOwned = /^(holder|at|open|locked|been|visits|lit|night)$/.test(item.fact.split('(')[0])
        const maybe = !names.length && (item.variableOnly ?? 0) > 0
        const who = names.length ? names.join('/')
          : engineOwned ? '引擎自带的动作'
          : maybe ? `看不出来（${variableOnly.length} 条用变量写的规则可能设了它）`
          : '没人设'
        return `${item.fact}←${who}`
      }).join('；')}］`
      : ''
    const moverText = gate.movers?.length ? ` + 动作 ${gate.movers.join('、')}` : ''
    const ways = gate.aboutWorld
      ? '等时辰'
      : `${gate.ways.length} 种闸门${producerText}${moverText}`
    console.log(`  ${gate.place} 往${gate.direction}：${ways}`)
  }
}

// ---- 5. 成功率表：属性 × 难度 ----
function odds(value, difficulty, bonus = 0) {
  let success = 0
  let partial = 0
  let failure = 0
  const total = diceSides ** diceCount
  for (let a = 1; a <= diceSides; a++) {
    for (let b = 1; b <= diceSides; b++) {
      const sum = a + b + value + bonus
      if (sum >= difficulty) success++
      else if (sum >= difficulty - partialWithin) partial++
      else failure++
    }
  }
  return { success: success / total, partial: partial / total, failure: failure / total }
}

const wantOdds = process.argv.includes('--odds')
console.log(`数值自检：${attributes.length} 项属性（${range.min}–${range.max}）、${diceCount}d${diceSides}、`
  + `要掷骰的动作 ${checkActions.length} 个、三档文案 ${outcomeLines} 句`)
if (wantOdds || checkActions.length) {
  const difficulties = [...new Set(checkActions.flatMap(([, action]) => {
    const difficulty = action.check?.difficulty
    if (typeof difficulty === 'number') return [difficulty]
    return Object.values(difficulty ?? {}).filter(item => typeof item === 'number')
  }))].sort((a, b) => a - b)
  const list = difficulties.length ? difficulties : [6, 8, 10, 12]
  console.log('')
  console.log('成功率（属性 → 难度）')
  const head = ['属性', ...list.map(item => `难度${item}`)].join('  ')
  console.log('  ' + head)
  for (let value = 1; value <= Math.min(range.max, 5); value++) {
    const cells = list.map(difficulty => {
      const result = odds(value, difficulty)
      return `${Math.round(result.success * 100)}%/${Math.round(result.partial * 100)}%/${Math.round(result.failure * 100)}%`
    })
    console.log('  ' + [String(value).padEnd(4), ...cells].join('  '))
  }
  console.log('  （成/勉强/不成）')
}

// ---- 5. 成长的天花板 ----
for (const attribute of attributes) {
  const sources = addSources[attribute]?.length ?? 0
  const reachable = range.max
  console.log(`  「${numbers.attributes[attribute]?.name ?? attribute}」有 ${sources} 条增长来源，上限 ${reachable}`)
}

// ---- 结论 ----
if (warnings.length) {
  console.log('')
  for (const text of warnings) console.log('  · ' + text)
}
if (problems.length) {
  console.log('')
  for (const text of problems) console.log('- ' + text)
  console.log('')
  console.log(`${problems.length} 个问题。`)
  process.exit(1)
}
console.log('')
console.log(`没有发现问题${warnings.length ? `（${warnings.length} 条提醒）` : ''}。`)
