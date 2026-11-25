// 把 a3 写的 `after_variants`（某个结局之下、再多一个条件时这个人怎么说）接进规则。
//
// 容器形状（`content/voice_examples.json` 顶层）：
//   { "ending": "walked_away",                      // 可选，不写就是 walked_away
//     "when": { "left_on_the_altar(item:silver_ring)": "这个条件意味着什么" },
//     "char:border_guard": "……", ... }
//
// 生成的规则比通用的 `after_<结局>_<人>` 多一层条件，所以自然优先命中。
//
//   node tools/gen-variant-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const variants = examples.after_variants ?? {}
const ending = typeof variants.ending === 'string' && variants.ending.trim() ? variants.ending.trim() : 'walked_away'
const extras = Object.keys(variants.when ?? {}).filter(fact => fact !== 'ending')

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let added = 0
let updated = 0
for (const [id, line] of Object.entries(variants)) {
  if (!id.startsWith('char:') || !line) continue
  const short = id.split(':')[1]
  const rule = {
    id: `after_${ending}_${short}_variant`,
    meaning: `${ending} 之后再加上「${extras.join('、')}」时：${line}`,
    who: id,
    when: { heard: '{greet: $what}' },
    if: [{ fact: `ending(story:main, ending:${ending})` }, ...extras.map(fact => ({ fact }))],
    then: [{ say: '{greet nod: $what}', text: line }],
  }
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
}

// 这些规则要排在通用的 after_* 前面：同分时先赢，而且它们本来就该更优先。
const mine = doc.rules.filter(rule => rule.id.endsWith('_variant'))
doc.rules = doc.rules.filter(rule => !rule.id.endsWith('_variant'))
doc.rules.splice(0, 0, ...mine)

writeJsonAtomic(path, doc)
console.log(`${ending} 的变体：新增 ${added} 条，更新 ${updated} 条，条件 ${1 + extras.length} 个（${extras.join('、')}），共 ${doc.rules.length} 条规则。`)
