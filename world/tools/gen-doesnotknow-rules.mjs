// 把 a3 写的 `does_not_know`（每个人说“不知道”的方式）接进规则。
//
// “不知道”是游戏里最常出现的一个回答：玩家会问很多他自己都没答案的事，而大部分人确实不知道。
// 所以这句不能是助手的话（“X 不知道 Y”），得是他们的：有人撇清、有人反问、
// 有人说“有些事不知道反而好”、有人干脆不回答。
//
// 触发：被问到“你知道某件事吗”，而这个人确实不知道那条事实。
//
//   node tools/gen-doesnotknow-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const layer = examples.does_not_know ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let added = 0
let updated = 0
for (const [id, line] of Object.entries(layer)) {
  if (!id.startsWith('char:') || typeof line !== 'string' || !line.trim()) continue
  const short = id.split(':')[1]
  const rule = {
    id: `does_not_know_${short}_in_own_words`,
    meaning: `被问到自己不知道的事：${line}`,
    who: id,
    when: { heard: '{ask: knows($self, $secret)}' },
    // 第二遍：同一个人被连问几件事，别每次都回同一句。`answered_off_limits` 就是那把锁，
    // 由这里**落下**——`does_not_know_*_again` 那 47 条读它。改这段记得两半一起改。
    if: [
      { fact: 'not knows($self, $secret)' },
      { fact: 'not answered_off_limits($self)' },
    ],
    then: [
      { say: '{answer: not knows($self, $secret)}', text: line },
      { now: 'answered_off_limits($self)' },
    ],
  }
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
}

writeJsonAtomic(path, doc)
console.log(`“不知道”：新增 ${added} 条，更新 ${updated} 条，共 ${doc.rules.length} 条规则。`)
