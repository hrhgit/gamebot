// 面包抵船费：三个试玩玩家里有两个第一反应就是给面包。
//
// a3 的判据：**被拒绝是世界的规矩，没反应是世界的漏洞。** 给了面包什么都不发生，
// 玩家会以为自己判断错了——而那比被拒绝更糟。
//
//   node tools/wire-bread-ferry.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rule = {
  id: 'ferryman_takes_the_bread_instead_of_coin',
  meaning: '拿黑面包抵船费：他接了，掰成两半，让玩家上船',
  who: 'char:ferryman',
  when: { saw: '$who: give(to=$self, thing=item:bread)' },
  if: [{ fact: 'not ferries_free(player)' }, { fact: 'not took_bread_for_the_crossing(player)' }],
  then: [
    {
      say: '{thank nod: $who: give(to=$self, thing=item:bread)}',
      to: '$who',
      narration: true,
      text: '（他把面包掰成两半，一半塞进自己嘴里，一半揣进怀里。）「上来吧。」他说。「今天风小。」',
    },
    { now: 'took_bread_for_the_crossing(player)' },
    { now: 'ferries_free(player)' },
  ],
}

const index = doc.rules.findIndex(item => item.id === rule.id)
if (index >= 0) doc.rules[index] = rule
else doc.rules.push(rule)

writeJsonAtomic(path, doc)
console.log(`面包抵船费：${index >= 0 ? '更新' : '新增'}，共 ${doc.rules.length} 条规则。`)
