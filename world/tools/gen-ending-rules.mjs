// 把 a3 写的“结局之后每个人怎么说”（`after_endings`）接进规则。
//
// 一条对应一个（结局 × 人）：只有当那个结局成立、玩家去跟这个人搭话时，他才说这一句。
// 这些句子写的是结局落到他身上的后果，不评价结局好坏——同一个人换一个结局，说的话完全不同。
//
//   node tools/gen-ending-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const after = examples.after_endings ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const endings = ['king_wakes', 'new_ruler', 'secret_kept', 'walked_away']

let added = 0
let updated = 0
for (const ending of endings) {
  for (const [id, byEnding] of Object.entries(after)) {
    if (!id.startsWith('char:')) continue
    const line = byEnding?.[ending]
    if (!line) continue
    const short = id.split(':')[1]
    const rule = {
      id: `after_${ending}_${short}`,
      meaning: `${ending} 之后，${line}`,
      who: id,
      when: { heard: '{greet: $what}' },
      if: [{ fact: `ending(story:main, ending:${ending})` }],
      then: [{ say: '{greet nod: $what}', text: line }],
    }
    const index = doc.rules.findIndex(item => item.id === rule.id)
    if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
  }
}

// 之前手写的四条“结局之后”被这批覆盖了，删掉免得同分撞车
const legacy = ['priest_is_quieter_after_the_secret_is_kept']
doc.rules = doc.rules.filter(rule => !legacy.includes(rule.id))

// 这些规则的意图是“结局之后先说这一句”，放在文件最前面，同条件下先赢
const mine = doc.rules.filter(rule => rule.id.startsWith('after_'))
doc.rules = doc.rules.filter(rule => !rule.id.startsWith('after_'))
doc.rules.splice(0, 0, ...mine)

writeJsonAtomic(path, doc)
console.log(`新增 ${added} 条，更新 ${updated} 条，共 ${doc.rules.length} 条规则。`)
