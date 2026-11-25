// 神父现在要“求他开口”才说。三件事：
//   1. 坦白规则的条件改成 priest_told_you —— 问一句不再是路；
//   2. priest_hesitates：他后面的话里多一句“你也别全信”，而且再问他会少说；
//   3. priest_prays_for_you：你陪他跪过，他替你说话。
//
//   node tools/wire-priest.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 1. 坦白规则：先求他开口
const confess = doc.rules.find(rule => rule.id === 'old_priest_confesses_at_the_cause')
if (!confess) { console.error('找不到坦白规则'); process.exit(1) }
if (!(confess.if ?? []).some(condition => condition.fact === 'priest_told_you(player)')) {
  confess.if = [...(confess.if ?? []), { fact: 'priest_told_you(player)' }]
}
confess.meaning = '求他开口之后，他才说湖边的旧约'

// 2 & 3. 两个代价事实各自有下一句话
const rules = [
  {
    id: 'priest_hesitates_when_you_ask_again',
    meaning: '他说过“你也别全信”：再问，他自己先打折扣',
    who: 'char:old_priest',
    when: { heard: '{ask: knows(char:old_priest, secret:lake_bargain)}' },
    if: [{ fact: 'priest_hesitates(player)' }],
    then: [{ say: '{answer nod: knows(char:old_priest, secret:lake_bargain)}', to: 'player', text: '「我说过了，」他先开口，「我记得的只有一半。另一半你得去问别人——问得越少，你越容易当我全对。」' }],
  },
  {
    id: 'priest_speaks_for_you_after_the_kneel',
    meaning: '你陪他跪过：他在别人面前替你说话',
    who: 'char:old_priest',
    when: { heard: '{greet: $what}' },
    if: [{ fact: 'priest_prays_for_you(player)' }, { fact: 'not priest_prayed_once(player)' }],
    then: [
      { say: '{greet nod: $what}', to: 'player', text: '他看见你，先点了点头。「那个人跪过。」他对旁边的人说，然后才转向你：「你问吧。这次我不绕。」' },
      { now: 'priest_prayed_once(player)' },
    ],
  },
]

let added = 0
let replaced = 0
for (const rule of rules) {
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) { doc.rules[index] = rule; replaced++ } else { doc.rules.push(rule); added++ }
}

writeJsonAtomic(path, doc)
console.log(`神父：坦白规则加了门槛；新增 ${added} 条、更新 ${replaced} 条，共 ${doc.rules.length} 条。`)
