// **"我是来送信的"那句话，别人也接得住。**
//
// a3 说的：`is(player, role:messenger)` 是一个事实——**而事实能被别人引用**。
// 这条是第一个引用它的人：玛尔塔（客栈老板娘）听见你是送信的，就给你一个具体的去处。
//
//   node tools/add-role-references.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rule = {
  id: 'innkeeper_offers_a_bed_to_a_messenger',
  meaning: '你是送信的（is(player, role:messenger)）：老板娘认得这个身份，而它换来一个具体的去处',
  who: 'char:innkeeper',
  when: { heard: '{greet: $what}' },
  if: [
    { fact: 'is(player, role:messenger)' },
    { fact: 'not offered_a_bed(char:innkeeper)' },
  ],
  then: [
    {
      say: '{greet nod: $what}',
      to: 'player',
      text: '（她把手在围裙上擦了擦。）送信的？（她往楼上偏了偏头。）邮车来的时候你们都住我这儿。楼上最里头那间，床板硬，可是窗朝南。',
    },
    { now: 'offered_a_bed(char:innkeeper)' },
    { now: 'can_rest_at(char:innkeeper, player)' },
  ],
}

const index = doc.rules.findIndex(item => item.id === rule.id)
if (index >= 0) doc.rules[index] = rule
else doc.rules.push(rule)

writeJsonAtomic(path, doc)
console.log(`"我是来送信的"现在有人接得住了（共 ${doc.rules.length} 条）`)
