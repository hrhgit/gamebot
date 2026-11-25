// 夜里被人打招呼：这些人这个时辰还醒着，说话比白天低、比白天短，而且他知道他那边是夜里。
//
// 数据在 `voice_examples.json` 的 `night_greetings`。
//
// 两个要点（都是踩出来的）：
//   1. 条件里没有 OR，所以夜里拆两段：`hour >= 20` 和 `hour < 6`；
//   2. 光靠“多一个条件”赢不了手写的那几条招呼规则（它们有两个条件），
//      所以模式里**写死一个词**（at / heading / not at）——**具体词比变量优先**，这样它总能赢。
//
//   node tools/gen-night-greet-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const layer = examples.night_greetings ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const FORMS = [
  { slug: 'where', heard: '{greet: at(player, $place)}', say: '{greet nod: at(player, $place)}' },
  { slug: 'heading', heard: '{greet: heading(player, $place)}', say: '{greet nod: heading(player, $place)}' },
  { slug: 'not_yet', heard: '{greet: not at(player, $place)}', say: '{greet nod: not at(player, $place)}' },
]
const HALVES = [
  { slug: 'late', condition: { compare: 'hour', of: 'world', op: '>=', to: 20 } },
  { slug: 'early', condition: { compare: 'hour', of: 'world', op: '<', to: 6 } },
]

// 先清掉旧形状（四段：night_greeting_<人>_<late|early>），再写新的——
// 反过来的话，清理的正则会连刚写的三条一起删掉。
const before = doc.rules.length
doc.rules = doc.rules.filter(rule => !/^night_greeting_[a-z_]+_(late|early)$/.test(String(rule.id)))
const removed = before - doc.rules.length

let added = 0
let updated = 0

for (const [id, line] of Object.entries(layer)) {
  if (!id.startsWith('char:') || typeof line !== 'string' || !line.trim()) continue
  const short = id.split(':')[1]
  for (const form of FORMS) {
    for (const half of HALVES) {
      const rule = {
        id: `night_greeting_${short}_${form.slug}_${half.slug}`,
        meaning: `夜里被招呼（${form.slug}/${half.slug}）：${line}`,
        who: id,
        when: { heard: form.heard },
        if: [half.condition],
        then: [{ say: form.say, to: '$speaker', text: line.trim(), narration: true }],
      }
      const index = doc.rules.findIndex(item => item.id === rule.id)
      if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
    }
  }
}

writeJsonAtomic(path, doc)
console.log(`夜里招呼：清掉旧形状 ${removed} 条，新增 ${added} 条，更新 ${updated} 条，共 ${doc.rules.length} 条规则。`)
