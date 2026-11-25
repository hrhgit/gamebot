// 从 content/voice_examples.json 的 reactions 生成“听玩家说一件事”的反应规则。
//
// 治的是“复读”：玩家说「铁匠在铺子里」，现在是「（咧嘴笑）铁匠在铺子里」——把话翻一遍。
// 有了 text，显示的是这个人自己的话（「对。水比去年低了这么多……」），结构里那句话照旧。
//
//   node tools/gen-reaction-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 最常被说到的两种事实：某人在哪、某人是什么身份。真假由世界事实判。
const shapes = [
  {
    kind: 'at',
    when: '{tell: at($who, $where)}',
    truth: 'at($who, $where)',
    yes: '{tell nod: at($who, $where)}',
    no: '{tell frown: not at($who, $where)}',
  },
  {
    kind: 'is',
    when: '{tell: is($who, $role)}',
    truth: 'is($who, $role)',
    yes: '{tell nod: is($who, $role)}',
    no: '{tell frown: not is($who, $role)}',
  },
]

let added = 0
let updated = 0
for (const [id, person] of Object.entries(examples.characters ?? {})) {
  const reactions = examples.reactions?.[id]
  if (!reactions) continue
  const short = id.split(':')[1]
  for (const shape of shapes) {
    const pairs = [
      { suffix: 'true', fact: shape.truth, say: shape.yes, text: reactions.true_but_more, meaning: '玩家说的是真的：接住，再补一句自己知道的' },
      { suffix: 'false', fact: `not ${shape.truth}`, say: shape.no, text: reactions.false, meaning: '玩家说的是假的：当场纠正' },
    ]
    for (const pair of pairs) {
      if (!pair.text) continue
      const rule = {
        id: `react_${short}_${shape.kind}_${pair.suffix}`,
        meaning: pair.meaning,
        who: id,
        when: { heard: shape.when },
        if: [{ fact: pair.fact }],
        then: [{ say: pair.say, text: pair.text }],
      }
      const index = doc.rules.findIndex(item => item.id === rule.id)
      if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
    }
  }
}

writeJsonAtomic(path, doc)
console.log(`新增 ${added} 条，更新 ${updated} 条，共 ${doc.rules.length} 条规则。`)
