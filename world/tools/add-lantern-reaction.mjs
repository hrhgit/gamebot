// 复核：「送出船舱灯后只收下未兑现」——**守卫完全没看灯**，也没有提到光亮、换班照明或找到灯的经历。
//
// 现在的 `thanks_gate_guard_in_own_words` 是"收到任何东西都塞进怀里"。
// 这一条比它更具体（写明了是哪一样东西），所以会先赢：
// **他看灯、认灯、并且说他会拿它干什么。**
//
//   node tools/add-lantern-reaction.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const give = {
  id: 'gate_guard_looks_at_the_lantern',
  meaning: '把船舱里那盏灯给他：（**他会看它，因为灯是能用的东西**）——而他说了他要拿它干什么',
  who: 'char:gate_guard',
  when: { saw: '$who: give(to=$self, thing=item:wreck_lantern)' },
  if: [{ fact: 'not has_the_lantern(char:gate_guard)' }],
  then: [
    {
      say: '{thank nod: $who: give(to=$self, thing=item:wreck_lantern)}',
      to: '$who',
      text: '（他这次接了之后把它举起来，对着门洞那边照了照。灯芯还在烧。）……这灯好。门洞里那两盏早就不亮了，上头不给换。我拿它顶一顶。',
    },
    { now: 'has_the_lantern(char:gate_guard)' },
    { now: 'likes(char:gate_guard, player)' },
  ],
}

const later = {
  id: 'gate_guard_thanks_you_again_at_night',
  meaning: '夜里过东门：他用你给的那盏灯照着门洞——**兑现"拿它顶一顶"那句话**',
  who: 'char:gate_guard',
  when: { heard: '{greet: $what}' },
  if: [
    { fact: 'has_the_lantern(char:gate_guard)' },
    { fact: 'night(world)' },
    { fact: 'not thanked_for_the_lantern(char:gate_guard)' },
  ],
  then: [
    {
      say: '{greet nod: $what}',
      to: 'player',
      text: '（门洞里立着一根木杆，你那盏灯挂在上面，火苗被风吹得贴着火罩。）你那盏灯。今晚就靠它了。',
    },
    { now: 'thanked_for_the_lantern(char:gate_guard)' },
  ],
}

for (const rule of [give, later]) {
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) doc.rules[index] = rule
  else doc.rules.push(rule)
}

writeJsonAtomic(path, doc)
console.log(`守门人看灯 + 夜里兑现（共 ${doc.rules.length} 条）`)
