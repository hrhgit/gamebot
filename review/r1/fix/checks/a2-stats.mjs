// 数值这一块的检查：属性、骰子、成长。
//
// 这个文件只做“数据层面”能判的事——它不去玩一局（那是 a2-play 的事），
// 它回答四个问题：
//
//   1. 每个要掷骰的动作，三档结果都有话说吗？（success / partial / failure 各有 text）
//   2. 属性、难度、加成的取值都在合法范围里吗？
//   3. 每一种属性都有涨的路吗？（没有的话，那条成长方向是死的）
//   4. 每种“属性 × 难度”的成功率大概多少？（a1 写关口时用这张表取数）
//
// 命令行：
//   node checks/a2-stats.mjs              跑一遍
//   node checks/a2-stats.mjs --odds       只打成功率表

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
    if (outcome !== 'success' && changes.length === 0) {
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

// ---- 3. 成功率表：属性 × 难度 ----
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

// ---- 4. 成长的天花板 ----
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
