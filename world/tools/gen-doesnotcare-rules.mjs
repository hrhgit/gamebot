// 玩家说一件与他无关的事时，这个人怎么应一声。
//
// `reactions` 那一层原本写了三支：真的、假的、**不在乎**。前两支接上了，第三支一直没有规则——
// 45 句写在数据里、永远不会被说出来。问题不在数据，在信号：
// `tell` 的规则只能判“这件事真的 / 假的”，**没有“这件事跟我没关系”这个信号**。
//
// 所以这里按“最后才用”来接：**不带任何条件**。谁有判断（真的 / 假的，1 个条件以上）谁先赢；
// 只有所有有判断的规则都不适用时，才落到“嗯”。（同一个触发、条件少的排在后面。）
//
//   node tools/gen-doesnotcare-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let added = 0
let updated = 0

// 有些人的“不在乎”已经和他们的性格合在一条规则里了（小蒂：她知道，然后把话头拽走）。
// 那种情况只留一条，别再生成一条同触发的兜底——两条都会是死的。
const SKIP_PEOPLE = new Set(['char:child_ti'])

for (const [id, person] of Object.entries(examples.reactions ?? {})) {
  if (SKIP_PEOPLE.has(id)) { doc.rules = doc.rules.filter(item => !String(item.id).startsWith(`does_not_care_${id.split(':')[1]}`)); continue }
  if (!id.startsWith('char:')) continue
  const line = typeof person?.does_not_care === 'string' ? person.does_not_care.trim() : ''
  if (!line) continue
  const short = id.split(':')[1]
  // 对“他说某人在哪儿 / 某人是什么”这种，可以判“那个人我不在乎”（所以那句“嗯”才是对的）
  const shapes = [
    { heard: '{tell: at($who, $where)}', truth: 'at($who, $where)', say: '{tell: at($who, $where)}' },
    { heard: '{tell: is($who, $role)}', truth: 'is($who, $role)', say: '{tell: is($who, $role)}' },
    { heard: '{tell: $what}', truth: null, say: '{tell: $what}' },
  ]
  // 这个人已经有“什么都说”的手写规则（无条件 {tell: $what}）时，不要再生成同触发的——
  // 同一句话只能被一条规则说。


  for (const shape of shapes) {
    const conditions = shape.truth
      ? [{ fact: shape.truth }, { fact: 'not likes($self, $who)' }]
      : []
    const rule = {
    id: `does_not_care_${short}_${shape.truth ? 'about_someone' : 'in_own_words'}`,
    meaning: `说了件与他无关的事，只应一声：${line}`,
    who: id,
    when: { heard: shape.heard },
    // 只应一声“嗯”，换个词回答也一样——这是故意的，不是漏了变量
    same_answer: true,
    conditions,
    then: [{ say: shape.say, text: line }],
  }
  delete rule.conditions
  if (conditions.length) rule.if = conditions
    const index = doc.rules.findIndex(item => item.id === rule.id)
    if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
  }
}

writeJsonAtomic(path, doc)
console.log(`不关心：新增 ${added} 条，更新 ${updated} 条，共 ${doc.rules.length} 条规则。`)
