// 每个人被道别时怎么应一声。
//
// 以前所有人共用一句「路上小心。」——**道别是一段对话的最后一句**，和打招呼一样值得每人一句。
// 数据在 `characters.<id>.lines` 里 shape 为「告辞」的那一条（45 个人写了）。
//
// 跳过：和这个人 greeting 一样的（玩家会连着看到两遍同一句）。
//
//   node tools/gen-farewell-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const world = (() => {
  try { return JSON.parse(readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {} } catch { return {} }
})()
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let added = 0
let updated = 0
let skipped = 0

for (const [id, person] of Object.entries(examples.characters ?? {})) {
  if (!id.startsWith('char:')) continue
  const line = (person.lines ?? []).find(item => item.shape === '告辞')
  const says = line?.says?.trim()
  if (!says) continue
  if (says === (world[id]?.greeting ?? '').trim()) { skipped++; continue }
  const short = id.split(':')[1]
  const rule = {
    id: `farewell_${short}_in_own_words`,
    meaning: `被道别时：${says}`,
    who: id,
    when: { heard: '{farewell: $what}' },
    then: [{ say: '{tell wave: $what}', text: says }],
  }
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
}

writeJsonAtomic(path, doc)
console.log(`道别：新增 ${added} 条，更新 ${updated} 条，跳过 ${skipped} 个（那句和他的 greeting 一样），共 ${doc.rules.length} 条规则。`)
