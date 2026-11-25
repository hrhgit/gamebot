// 把 a3 写的 `threatened`（每个人被威胁时怎么反应）接进规则。
//
// 触发是“听见有人威胁自己”：正文照旧记事实（记忆、匹配要用），**玩家看到的措辞来自 `text`**。
// 这一层和 `thanks` 正好相反：给东西的时候人是好的一面，被威胁的时候人最不像平时的自己
// （船夫不反抗，他把你送走；界碑老人不怕，他只是习惯了拦不住人）。
//
//   node tools/gen-threatened-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const lines = examples.threatened ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let added = 0
let updated = 0
for (const [id, line] of Object.entries(lines)) {
  if (!id.startsWith('char:') || !line) continue
  const short = id.split(':')[1]
  const rule = {
    id: `threatened_${short}_in_own_words`,
    meaning: `被威胁时的反应：${line}`,
    who: id,
    // 威胁和骂都算“冲着我来”，两种都接
    when: { heard: '{threaten: $what}' },
    then: [{ say: '{ask: $what}', to: 'player', text: line }],
  }
  // 这个人已经有一条自己的、同触发的手写规则（还带状态变化）时，别再生一条同分的
  const handWritten = doc.rules.some(item => item.id !== rule.id && item.who === id
    && item.when?.heard === '{threaten: $what}'
    && (item.if ?? []).length === 0
    && (item.then ?? []).some(effect => effect.now || effect.do || effect.add))
  if (handWritten) { doc.rules = doc.rules.filter(item => item.id !== rule.id); continue }

  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
}

writeJsonAtomic(path, doc)
console.log(`新增 ${added} 条，更新 ${updated} 条，共 ${doc.rules.length} 条规则。`)
