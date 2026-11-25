// “被问起某个人”：玩家提到/问到第三个人时，这个人怎么接。
//
// 数据在 `characters.<id>.lines` 里 shape 以「被问起某个人」开头的那几条，每条自带 `line`（触发句）
// 和 `says`（他怎么说）。这类句子以前写了但没有任何规则接——**玩家提到某人，另一个人不会有反应**。
//
//   node tools/gen-about-someone-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let added = 0
let updated = 0
let skipped = 0

for (const [id, person] of Object.entries(examples.characters ?? {})) {
  if (!id.startsWith('char:')) continue
  const lines = (person.lines ?? []).filter(item => String(item.shape ?? '').startsWith('被问起某个人'))
  let index = 0
  for (const line of lines) {
    if (!line.line || !line.says) continue
    index++
    const short = id.split(':')[1]
    const rule = {
      id: `about_someone_${short}_${index}`,
      meaning: `被问起：${line.line} → ${line.says}`,
      who: id,
      when: { heard: line.line },
      then: [{ say: line.line, text: line.says.trim() }],
    }
    // 已经有同样触发的规则时不生成（避免同分抢）
    const clash = doc.rules.some(item => item.id !== rule.id && item.who === id && item.when?.heard === rule.when.heard)
    if (clash) { skipped++; continue }
    const found = doc.rules.findIndex(item => item.id === rule.id)
    if (found >= 0) { doc.rules[found] = rule; updated++ } else { doc.rules.push(rule); added++ }
  }
}

writeJsonAtomic(path, doc)
console.log(`被问起某个人：新增 ${added} 条，更新 ${updated} 条，跳过 ${skipped} 条，共 ${doc.rules.length} 条规则。`)
