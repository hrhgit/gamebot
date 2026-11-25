// 把 a3 新加的三种“代价事实”接上反应（a1-facts 报的三个死事实）。
//
// 原则照旧：**代价要在下一次说话时兑现**，而且不只是一句话——要让玩家知道下一步该干什么。
//
//   node tools/wire-new-costs.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rules = [
  {
    id: 'watchman_remembers_you_were_pushed_through',
    meaning: '你被“行吧，进去”放进来过一次：守卫记得你，也记得那句警告',
    who: 'char:watchman',
    when: { heard: '{greet: $what}' },
    if: [{ fact: 'admitted_by_force(player)' }],
    then: [{ say: '{greet nod: $what}', to: 'player', text: '「我说过别让我在里头看见你第二次。」他挡了半步，又让开。「……进去吧。这次我不看。」' }],
  },
  {
    id: 'witch_asks_for_the_thing_she_named',
    meaning: '女巫只说了一句免费的：再去问她，她先要东西',
    who: 'char:witch',
    when: { heard: '{ask: knows(char:witch, secret:ritual_cure)}' },
    if: [{ fact: 'witch_wants_something(player)' }, { fact: 'not knows(player, secret:ritual_cure)' }],
    then: [{ say: '{tell: wants(char:witch, item:silver_ring)}', to: 'player', text: '「剩下两样，你拿什么换？」她把手伸着，没有收回去。' }],
  },
  {
    id: 'witch_reminds_you_of_the_task',
    meaning: '她给你派了活：再去问她，她先问活干完了没有',
    who: 'char:witch',
    when: { heard: '{ask: knows(char:witch, secret:ritual_cure)}' },
    if: [{ fact: 'witch_set_you_a_task(player)' }, { fact: 'not knows(player, secret:ritual_cure)' }],
    then: [{ say: '{greet nod: $what}', to: 'player', text: '「碗还在门口。」她连头都没抬。「你把它办成了再来问我。」' }],
  },
]

let added = 0
let replaced = 0
for (const rule of rules) {
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) { doc.rules[index] = rule; replaced++ } else { doc.rules.push(rule); added++ }
}

writeJsonAtomic(path, doc)
console.log(`新代价接上：新增 ${added} 条、更新 ${replaced} 条，共 ${doc.rules.length} 条规则。`)
