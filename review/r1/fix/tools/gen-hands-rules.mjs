// 把 a3 写的 `hands`（这个人手边正在做什么）接进规则。
//
// 用法：玩家**打量**一个人时，他一边继续手上的活，一边露出一点心情。
// 这是 LIGHT 里最像人的一点——人不解释自己，只让手上的事漏出来
// （守卫抱怨十二个人六张床、老板娘搅锅、王后手放在膝上一动不动）。
//
// 和 greeting（第一次见面那句）、greet（被搭话时的短反应）分开用：那两句是“说话”，
// 这句是“手在做什么”。
//
//   node tools/gen-hands-rules.mjs

import { readFileSync, writeFileSync } from 'node:fs'

const characters = JSON.parse(readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {}
const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const hands = examples.hands ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let added = 0
let updated = 0
let skipped = 0
for (const [id, person] of Object.entries(characters)) {
  const line = hands[id]
  if (!line || !(person.traits ?? []).includes('person')) { skipped++; continue }
  const short = id.split(':')[1]
  const rule = {
    id: `hands_${short}_when_looked_at`,
    meaning: `被打量时手边在做什么：${line}`,
    who: id,
    when: { saw: '$who: look(on=$self)' },
    if: [{ fact: 'feels($self, $mood)' }],
    then: [{ say: '{tell: feels($self, $mood)}', to: '$who', text: line, narration: true }],
  }
  if (!doc.rules.some(item => JSON.stringify(item.then?.[0]?.say ?? '').includes('feels($self, $mood)'))) {
    // 保底不成立也没关系：下面按各人有没有 feels 事实决定
  }
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`新增 ${added} 条，更新 ${updated} 条，跳过 ${skipped} 个，共 ${doc.rules.length} 条。`)
