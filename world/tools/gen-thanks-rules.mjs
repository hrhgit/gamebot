// 把 a3 写的 `thanks`（每个人道谢的方式）接进规则。
//
// 触发是“看见有人把东西给了自己”：结构照旧记事实（`{thank: ... give(...)}`，进记忆、给检查比对），
// **玩家看到的措辞来自 `text`**——道谢的方式本身就是这个人的性格：
// 船夫会把硬币翻过来看反面，神父会把东西还回来，巨魔立刻兑现承诺。
//
//   node tools/gen-thanks-rules.mjs [char:id]

import { readFileSync, writeFileSync } from 'node:fs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const thanks = examples.thanks ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))
const selected = process.argv[2]
const { items } = JSON.parse(readFileSync(new URL('../content/items.json', import.meta.url), 'utf8'))
const food = items.filter(item => item.traits?.includes('food')).map(item => item.id)
const foodThanks = new Set(['char:message_runner', 'char:patient'])

let added = 0
let updated = 0
for (const [id, line] of Object.entries(thanks)) {
  if (!id.startsWith('char:') || !line || (selected && selected !== id)) continue
  const short = id.split(':')[1]
  const baseId = `thanks_${short}_in_own_words`
  const things = foodThanks.has(id) ? food : ['$thing']
  for (const [index, thing] of things.entries()) {
    const event = `$who: give(to=$self, thing=${thing})`
    const rule = {
      id: index === 0 ? baseId : `${baseId}_${thing.split(':')[1]}`,
      meaning: `收到东西时怎么道谢：${line}`,
      who: id,
      when: { saw: event },
      then: [{ say: `{thank smile: ${event}}`, to: '$who', text: line }],
    }
    const existing = doc.rules.findIndex(item => item.id === rule.id)
    if (existing >= 0) { doc.rules[existing] = rule; updated++ } else { doc.rules.push(rule); added++ }
  }
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`新增 ${added} 条，更新 ${updated} 条，共 ${doc.rules.length} 条规则。`)
