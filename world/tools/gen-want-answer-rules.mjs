// 把 a3 写的 `want_answers`（问“你想要这件吗”时，他答的是“为什么”，不是“要不要”）接进规则。
//
// 和 `secret_answers` 同一个形状，换了个维度：那层是“哪一件内情”，这层是“哪一件东西”。
// 通用那句会把六个人想要戒指的理由说成同一句「我想要银戒指」——事实对，但什么都不说。
//
// 触发：`{ask: wants(<谁>, <什么>)}`（人和东西都写死，才压得过通用那句）。
//
//   node tools/gen-want-answer-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8')
const layer = JSON.parse(examples).want_answers ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let added = 0
let updated = 0
let skipped = 0

for (const [id, table] of Object.entries(layer)) {
  if (!id.startsWith('char:') || typeof table !== 'object' || !table) continue
  for (const [thing, line] of Object.entries(table)) {
    if (!/^(item|loc|char):/.test(thing) || typeof line !== 'string' || !line.trim()) continue
    const short = id.split(':')[1]
    const slug = thing.split(':')[1]
    const trigger = `{ask: wants(${id}, ${thing})}`
    // 同一个触发上已经有手写的规则时不再生成（同一句话只能被一条规则说）
    // 只跳过“手写的”占位；自己生成过的那条要更新（不然改了数据它还是旧的）
    const taken = doc.rules.some(item => item.who === id && item.when?.heard === trigger && !String(item.id).startsWith('wants_'))
    if (taken) { skipped++; continue }
    const rule = {
      id: `wants_${short}_about_${slug}`,
      meaning: `被问到想要 ${thing}：${line}`,
      who: id,
      when: { heard: trigger },
      if: [{ fact: `wants(${id}, ${thing})` }],
      then: [{ say: `{answer: wants(${id}, ${thing})}`, text: line.trim() }],
    }
    const index = doc.rules.findIndex(item => item.id === rule.id)
    if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
  }
}

writeJsonAtomic(path, doc)
console.log(`具体的“想要”：新增 ${added} 条，更新 ${updated} 条，跳过 ${skipped} 条，共 ${doc.rules.length} 条规则。`)
