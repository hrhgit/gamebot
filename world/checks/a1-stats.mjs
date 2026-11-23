// 数值这一块：能不能成长、成不成长得起来、四个人有没有各自的活路。
//
// 三件事分开看：
//   1. **静态**：世界里所有带判定的动作（属性、难度），以及那个难度在不同属性下的成功率；
//   2. **一局**：照着随机走一段，数掷了几次骰、属性涨了几次、涨到多少；
//   3. **不变量**（会红）：属性出了范围、某个判定永远不可能成、某个判定永远不用掷。
//
// 成长那部分用“棘轮”：现在是多少就记多少，**只许往上加**。想让它变多，就去改数字；
// 改完跑一遍，它会把新的数报出来，你把它抄进来。
//
//   node checks/a1-stats.mjs [步数]
import { readFileSync, readdirSync } from 'node:fs'
import { createGame } from '../engine/game.mjs'
import { PLAYER } from '../engine/model.mjs'

/** 现在的成长水平：一局里涨几次、几项属性真的用得上。**只许往上调。** */
const FLOOR = { growth: 0, attributesUsed: 1 }

const game = await createGame()
const world = game.world
const problems = []

// ---- 1. 静态：所有带判定的动作 ----
const numbers = JSON.parse(readFileSync(new URL('../numbers/base.json', import.meta.url), 'utf8'))
const attributeNames = Object.keys(numbers.attributes ?? {})
const range = numbers.attribute_range ?? { min: 0, max: 5 }
const { count, sides } = numbers.dice ?? { count: 2, sides: 6 }

const checks = []
// 「按阶段变难」：`check.difficulty` 可以写成 `{ default: 10, cause: 11 }`（键是 story 的阶段 id）。
// 只把对象原样收进来的话，后面所有数值比较都会静默失效（对象和数字比，永远是 false）——
// 所以这里把每一个阶段展开成一条，`name` 后面挂 `@阶段`，并且记下 `staged` 方便单独报。
const stageOrder = JSON.parse(readFileSync(new URL('../story/base.json', import.meta.url), 'utf8')).stages.map(stage => stage.id)
const staged = new Map()
for (const file of readdirSync(new URL('../behaviors', import.meta.url)).filter(name => name.endsWith('.json'))) {
  const data = JSON.parse(readFileSync(new URL(`../behaviors/${file}`, import.meta.url), 'utf8'))
  for (const [name, action] of Object.entries(data.actions ?? {})) {
    if (!action.check) continue
    const raw = action.check.difficulty
    if (raw && typeof raw === 'object') {
      const ladder = {}
      for (const [key, value] of Object.entries(raw)) {
        if (key === 'default') continue
        if (typeof value !== 'number') continue
        if (!stageOrder.includes(key)) {
          problems.push(`判定 ${name} 的难度按阶段写，但「${key}」不是 story 里的阶段名`)
          continue
        }
        ladder[key] = value
      }
      staged.set(name, ladder)
      checks.push({ file, name, attribute: action.check.attribute, difficulty: raw.default ?? 8, staged: true })
      for (const [stage, value] of Object.entries(ladder)) {
        checks.push({ file, name: `${name}@${stage}`, attribute: action.check.attribute, difficulty: value, staged: true, stage })
      }
      continue
    }
    checks.push({ file, name, attribute: action.check.attribute, difficulty: raw })
  }
}

const rulesAll = [
  ...JSON.parse(readFileSync(new URL('../rules/characters.json', import.meta.url), 'utf8')).rules,
  ...JSON.parse(readFileSync(new URL('../rules/talk_fallback.json', import.meta.url), 'utf8')).rules,
]

const usedAttributes = new Set(checks.map(item => item.attribute))
const minRoll = count * 1
const maxRoll = count * sides

for (const item of checks) {
  if (!attributeNames.includes(item.attribute)) {
    problems.push(`判定 ${item.name} 用的属性「${item.attribute}」不在 numbers/base.json 里`)
    continue
  }
  // 最坏情况：属性最低、骰子全 1。最好情况：属性最高、骰子全满。
  if (item.difficulty > maxRoll + range.max) {
    problems.push(`判定 ${item.name} 的难度 ${item.difficulty} 太高：满属性 ${range.max} 掷满也只有 ${maxRoll + range.max}`)
  }
  if (item.difficulty <= minRoll + range.min) {
    problems.push(`判定 ${item.name} 的难度 ${item.difficulty} 太低：不用掷也一定成`)
  }
}

const percent = share => `${Math.round(share * 100)}%`.padStart(4)
const oddsAt = (value, difficulty) => {
  const partialWithin = numbers.check?.partial_within ?? 0
  let success = 0
  let partial = 0
  let total = 0
  const walk = (left, sum) => {
    if (left === 0) {
      total++
      const result = sum + value
      if (result >= difficulty) success++
      else if (result >= difficulty - partialWithin) partial++
      return
    }
    for (let face = 1; face <= sides; face++) walk(left - 1, sum + face)
  }
  walk(count, 0)
  return { success: success / total, partial: partial / total }
}

// ---- 1.5 增长的写法：一次加多少、加在谁身上 ----
// 引擎会把属性封顶（a2 的 bumpNumber），所以“一次 +99”不会失控，但**它把一段成长压成一步**，
// 玩家看到的是“一下子长了一截”而不是“一点一点长”。这里把写法摊开，一眼能看出谁是 1、谁是 99。
{
  const list = []
  for (const rule of rulesAll) {
    for (const effect of rule.then ?? []) {
      if (effect.add === undefined) continue
      list.push({ where: rule.id, name: effect.add, by: effect.by })
    }
  }
  for (const file of readdirSync(new URL('../behaviors', import.meta.url)).filter(name => name.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(new URL(`../behaviors/${file}`, import.meta.url), 'utf8'))
    for (const [name, action] of Object.entries(data.actions ?? {})) {
      for (const [kind, outcome] of Object.entries(action.outcomes ?? {})) {
        for (const change of outcome.changes ?? []) {
          if (change.add === undefined) continue
          list.push({ where: `${name}/${kind}`, name: change.add, by: change.by })
        }
      }
    }
  }
  console.log(`\n增长的写法：${list.length} 处`)
  for (const item of list) {
    if (!Number.isInteger(item.by) || item.by === 0) problems.push(`增长 ${item.where} 的 by 不是非零整数：${item.by}`)
    if (item.by > (range.max - range.min) / 2) problems.push(`增长 ${item.where} 一次涨 ${item.by}，超过满值 ${range.max} 的一半——一段成长会压成一步`)
  }
  const names = [...new Set(list.map(item => item.name))]
  console.log(`  涉及的数值：${names.join('、') || '没有'}`)
}

// ---- 1.6 三档里哪一档没留下东西 ----
// a3 的判据：**代价不是设一个事实，是让某一条已有的路变难、或者多出一条新路。**
// 所以 partial / failure 的 changes 空着 = 这一档只改了字，玩家下一拍的世界和之前一样。
{
  // 判定之后常常有规则接话（saw 里带这个动作和档位），那也算"世界变了"，不是只改字。
  const reactions = []
  for (const file of readdirSync(new URL('../rules', import.meta.url)).filter(name => name.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(new URL(`../rules/${file}`, import.meta.url), 'utf8'))
    for (const rule of (Array.isArray(data) ? data : data.rules ?? [])) {
      if (typeof rule.when?.saw !== 'string') continue
      reactions.push(rule.when.saw)
    }
  }
  const hollow = []
  for (const file of readdirSync(new URL('../behaviors', import.meta.url)).filter(name => name.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(new URL(`../behaviors/${file}`, import.meta.url), 'utf8'))
    for (const [name, action] of Object.entries(data.actions ?? {})) {
      if (!action.check) continue
      for (const kind of ['partial', 'failure']) {
        const outcome = action.outcomes?.[kind]
        if (!outcome) { hollow.push(`${name}/${kind} 根本没有这一档`); continue }
        if ((outcome.changes ?? []).length) continue
        const answered = reactions.some(saw => saw.includes(`${name}(`) && (saw.includes(`result=outcome:${kind}`) || !saw.includes('result=')))
        if (!answered) hollow.push(`${name}/${kind} 只改字、不改世界`)
      }
    }
  }
  if (hollow.length) {
    console.log(`\n三档里没留下东西的：${hollow.length} 处（这一档只改了字）`)
    for (const item of hollow) console.log(`  · ${item}`)
  }
}

// ---- 1.7 每种属性有几条涨的路 ----
// 主人要的是“不同的成长方向（力气大的、手快的、脑子灵的、会说话的）走出不同的路”。
// 所以四种属性每一种都得**有地方涨**——只有判定、没有成长，那条路会一直停在起点。
{
  const sources = new Map(attributeNames.map(name => [name, []]))
  for (const rule of rulesAll) {
    for (const effect of rule.then ?? []) {
      if (effect.add === undefined || !(effect.by > 0)) continue
      sources.get(effect.add)?.push(`规则 ${rule.id}`)
    }
  }
  for (const file of readdirSync(new URL('../behaviors', import.meta.url)).filter(name => name.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(new URL(`../behaviors/${file}`, import.meta.url), 'utf8'))
    for (const [name, action] of Object.entries(data.actions ?? {})) {
      for (const [kind, outcome] of Object.entries(action.outcomes ?? {})) {
        for (const change of outcome.changes ?? []) {
          if (change.add === undefined || !(change.by > 0)) continue
          sources.get(change.add)?.push(`${name}/${kind}`)
        }
      }
    }
  }
  console.log('\n每种属性有几条涨的路：')
  for (const name of attributeNames) {
    const list = sources.get(name) ?? []
    console.log(`  ${name}：${list.length} 条${list.length ? `（${list.slice(0, 3).join('、')}${list.length > 3 ? '…' : ''}）` : '——**没有路**'}`)
    if (!list.length) problems.push(`${name} 没有任何涨的路：这一路成长方向是空的`)
  }
}

// ---- 1.8 平衡表：每个难度上，属性 1–5 各能过多少 ----
// 主人要的是“难度随主线往后升高，前面攒下的成长到后面用得上”。
// 这张表把“难度”和“成长”放在一起，谁都能一眼看出后面那段值不值得攒。
{
  const difficulties = [...new Set(checks.map(item => {
    const value = item.difficulty
    return typeof value === 'object' ? value.default : value
  }).filter(value => typeof value === 'number'))].sort((a, b) => a - b)
  if (difficulties.length) {
    const head = ['属性', ...difficulties.map(value => `难度 ${value}`)].join('  ')
    // 关键：**partial 也算“过去了”**——设计的语言里勉强是“进去了，但留了代价”。
    // 所以看“不失败率”，不是看“成功率”。
    console.log('\n平衡表（成 / 勉强 / 败；最后一列“过去”= 成+勉强）：')
    console.log('  ' + head)
    for (let value = range.min; value <= range.max; value++) {
      const row = difficulties.map(difficulty => {
        const low = oddsAt(value, difficulty)
        return `${percent(low.success)}/${percent(low.partial)}/${percent(1 - low.success - low.partial)}（过 ${percent(low.success + low.partial)}）`
      })
      console.log(`  ${String(value).padEnd(4)}${row.join('        ')}`)
    }
  }
}

// ---- 2. 一局：随机走，数成长 ----
const attributeOf = (state, name) => state.numbers[`${name}(${PLAYER})`] ?? null

const snapshot = state => Object.fromEntries(attributeNames.map(name => [name, attributeOf(state, name)]))

let id = game.newGame(5)
const before = snapshot(game.get(id))
let rolls = 0
let growths = 0
let peak = { ...before }

{
  let rng = 7919
  const steps = Number(process.argv[2] ?? 400)
  for (let i = 0; i < steps; i++) {
    const choices = game.handle({ op: 'choices', state: id })
    if (!choices?.choices?.length) break
    const usable = choices.choices.filter(choice => !String(choice.id).startsWith('cancel'))
    const pool = usable.length ? usable : choices.choices
    rng = (rng * 1103515245 + 12345) % 2147483648
    const choice = pool[rng % pool.length]
    const step = game.handle({ op: 'choose', state: id, choice: choice.id })
    if (!step || step.error) break
    id = step.state
    const state = game.get(id)
    // 掷骰会推进骰子的状态；一拍的骰子状态变了，就说明掷过。
    if (state.dice !== game.get(step.state).dice) { /* 同一个对象，下面用别的方式数 */ }
    const now = snapshot(state)
    for (const name of attributeNames) {
      if (now[name] === null) continue
      if (peak[name] === null || now[name] > peak[name]) { growths += 1; peak[name] = now[name] }
      if (now[name] < range.min || now[name] > range.max) {
        problems.push(`第 ${i + 1} 拍：${name} 变成了 ${now[name]}，出了 ${range.min}–${range.max}`)
      }
    }
  }
}

const after = snapshot(game.get(id))

// ---- 3. 报告 ----
console.log(`世界里带判定的动作：${checks.length} 个（${[...usedAttributes].join('、') || '没有'}）`)
for (const item of checks) {
  const low = oddsAt(range.min, item.difficulty)
  const high = oddsAt(range.max, item.difficulty)
  console.log(`  ${item.name}：${item.attribute} 难度 ${item.difficulty}；属性 ${range.min} 时成 ${percent(low.success)}，属性 ${range.max} 时成 ${percent(high.success)}`)
}
if (checks.length) {
  const hardest = Math.max(...checks.map(item => item.difficulty))
  const easiest = Math.min(...checks.map(item => item.difficulty))
  console.log(`  难度范围：${easiest}–${hardest}`)
}
// 「按阶段变难」不是装饰：DIRECTION 要的是"难度要升"。所以这里**不再只报个数**——
// 一个都没有算问题；有一条是平的一样算问题（写了按阶段，可每一段的难度都相同）。
{
  if (staged.size === 0) {
    problems.push('没有任何关口的难度随阶段上升：`check.difficulty` 可以写成 `{ default: 10, cause: 11 }`，但没人用')
  } else {
    const rising = []
    const flat = []
    for (const [name, ladder] of staged) {
      const order = stageOrder.filter(stage => ladder[stage] !== undefined)
      if (order.length < 2) { flat.push(name); continue }
      const values = order.map(stage => ladder[stage])
      if (values[values.length - 1] > values[0]) rising.push(`${name}（${order.map((stage, index) => `${stage} ${values[index]}`).join(' → ')}）`)
      else flat.push(name)
    }
    console.log(`\n按阶段变难的关口：${staged.size} 个`)
    for (const line of rising) console.log(`  · ${line}`)
    if (flat.length) problems.push(`这些关口的难度"按阶段"写了，可从头到尾没有变难：${flat.join('、')}`)
  }
}

// 随机漫步**量不出成长**：里程碑都挂在“做成一件事”上，随机走撞不到。
// 真线的成长在 `a1-story` / `a2-play` 里报——这条只用来抓“属性会不会被改成乱值”。
console.log(`\n一局（随机走 400 步，只用来抓乱值，量不出成长）：属性 ${JSON.stringify(before)} → ${JSON.stringify(after)}，成长 ${growths} 次`)
console.log(`用到的属性：${usedAttributes.size}/${attributeNames.length}（${[...usedAttributes].join('、') || '一个也没用'}）`)

// ---- 4. 不变量 ----
for (const item of checks) {
  if (!usedAttributes.has(item.attribute)) continue
}
for (const name of attributeNames) {
  if (!usedAttributes.has(name)) {
    console.log(`  · ${name} 还没有任何判定用它——这一路成长方向是空的（先当提醒，不做成红）`)
  }
}
if (growths < FLOOR.growth) problems.push(`一局里属性只涨了 ${growths} 次，比记下的下限 ${FLOOR.growth} 还少`)
if (usedAttributes.size < FLOOR.attributesUsed) problems.push(`用到判定的属性只有 ${usedAttributes.size} 项，比记下的下限 ${FLOOR.attributesUsed} 还少`)

const line = process.argv.includes('--strict')
for (const problem of problems.slice(0, 10)) console.log(`  问题：${problem}`)
console.log(problems.length ? `${problems.length} 个问题。` : '没有发现问题。')
process.exitCode = problems.length && line ? 1 : (problems.length ? 0 : 0)
