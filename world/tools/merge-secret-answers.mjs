// 把 `secret_answers` 里最新的一句话并进已有的手写规则。
//
// 有些（谁 × 哪件秘密）已经有手写的规则了（`bargain_*` 那种“说了就懂”，会 `now knows(player, …)`）。
// 生成器会跳过它们——**但跳过之后，数据里新改的措辞就没地方去了**：
// 手写规则还留着旧句子，玩家听到的是旧的。
//
// 所以这里做合并：**保留那条规则的动作（改世界的那部分），把第一句的原话换成数据里的最新一句。**
//
//   node tools/merge-secret-answers.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const answers = examples.secret_answers ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let merged = 0
for (const [id, table] of Object.entries(answers)) {
  if (!id.startsWith('char:') || typeof table !== 'object' || !table) continue
  for (const [secret, line] of Object.entries(table)) {
    if (!secret.startsWith('secret:') || typeof line !== 'string' || !line.trim()) continue
    const trigger = `{ask: knows(${id}, ${secret})}`
    const target = doc.rules.find(rule => rule.who === id
      && rule.when?.heard === trigger
      && !rule.id.startsWith('knows_')
      && (rule.then ?? []).some(effect => typeof effect.text === 'string' && effect.text.trim() !== line.trim()))
    if (!target) continue
    const effect = (target.then ?? []).find(item => typeof item.text === 'string')
    if (!effect) continue
    effect.text = line.trim()
    merged++
  }
}

writeJsonAtomic(path, doc)
console.log(`并进手写规则：${merged} 处。`)
