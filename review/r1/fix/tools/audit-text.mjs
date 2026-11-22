// 读一遍玩家会看到的文字，找“不像人话”的地方。
//
// 随机走若干步（会说话、会给东西、会打量），把每一步的输出收集起来，检查几类明显的坏味道：
// 生 id（char:/item:/mood:/…）、没填的模板（$x 或 {}）、空引号、连续标点、“unknown”。
//
//   node tools/audit-text.mjs [步数]
import { createGame } from '../engine/game.mjs'

const game = await createGame()
const steps = Number(process.argv[2] ?? 400)

const raw = []
const empty = []
const doubled = []
let lines = 0

const suspicious = /(?:char|item|loc|role|mood|secret|dread|quest|ending|stage):[a-z_]/
const template = /\$[a-z]+|\{\s*\}|undefined|null/
const doubledPunct = /[，。！？、]{2,}/g

const check = text => {
  for (const line of String(text ?? '').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) continue
    lines++
    if (suspicious.test(trimmed)) raw.push(trimmed)
    if (template.test(trimmed)) empty.push(trimmed)
    if (doubledPunct.test(trimmed)) doubled.push(trimmed)
    if (/unknown/.test(trimmed)) empty.push(trimmed)
  }
}

for (let seed = 1; seed <= 3; seed++) {
  let id = game.newGame(seed)
  let rng = seed * 7919
  const roll = n => { rng = (rng * 1103515245 + 12345) % 2147483648; return rng % n }
  for (let i = 0; i < steps; i++) {
    const choices = game.handle({ op: 'choices', state: id })
    if (!choices?.choices?.length) break
    const usable = choices.choices.filter(choice => !String(choice.id).startsWith('cancel'))
    const choice = usable[roll(usable.length)] ?? usable[0]
    const step = game.handle({ op: 'choose', state: id, choice: choice.id })
    if (!step || step.error) { console.log('出错：', step?.error); break }
    // 只看玩家看到的文字：`replies` 里是结构化句子（给引擎和检查看的），不是给玩家看的
    check(step.text)
    id = step.state
  }
}

const report = (label, list) => {
  console.log(`${label}：${list.length} 处`)
  for (const line of [...new Set(list)].slice(0, 6)) console.log('  ' + line.slice(0, 90))
}
console.log(`看了 ${lines} 行（3 个种子 × ${steps} 步）`)
report('生 id', raw)
report('没填的模板 / unknown', empty)
report('连续标点', doubled)
