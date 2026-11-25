// 有夜间招呼的人，白天的招呼规则要加“白天”闸门（6:00–19:59）。
//
// 不然夜里那几条手写规则（比如铁匠的“铁料到了/王上还睡着”）还是赢——
// 它们条件比夜间规则多，条件多的优先。
//
// 判据：`night_greetings` 里有谁，就把这些人的 `{greet: $what}` 规则（已经带条件、
// 但没按时辰判断的）补上两个条件。没有夜间招呼的人不动。
//
//   node tools/fix-daytime-greets.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const nightPeople = new Set(Object.keys(examples.night_greetings ?? {}).filter(id => id.startsWith('char:')))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let touched = 0
for (const rule of doc.rules) {
  if (!nightPeople.has(rule.who)) continue
  if (rule.when?.heard !== '{greet: $what}') continue
  if (String(rule.id).startsWith('night_greeting_')) continue
  const conditions = rule.if ?? []
  if (!conditions.length) continue // 只补“已经有条件”的；无条件的本来就输给夜间规则
  if (conditions.some(c => c.compare === 'hour')) continue
  rule.if = [
    ...conditions,
    { compare: 'hour', of: 'world', op: '>=', to: 6 },
    { compare: 'hour', of: 'world', op: '<', to: 20 },
  ]
  touched++
}

writeJsonAtomic(path, doc)
console.log(`白天闸门：给 ${touched} 条招呼规则加了“6 点到 20 点”。`)
