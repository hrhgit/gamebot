// **三个身份各给一样世界的东西，而三样不同类**（a3 的设计）：
//
//   role:messenger 送信的 → 一张床（`can_rest_at`）—— **身体需要的东西**
//   role:kinsman   投亲的 → 一个姓（`claims_kin`）—— **身份需要的东西**
//   role:seeker    找人的 → 能问得更准（`can_ask_after_a_name`）—— **信息需要的东西**
//
// 为什么三条都要：**如果只有一个身份有回报，那三选一就是假的**——玩家第二次会直接选那一个。
//
// 三条都用 `{greet: at(player, loc:X)}`（点名地方 → specificity 0 → +1000），
// 否则它们会排在四条新闻后面。
//
//   node tools/add-role-payoffs.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rules = [
  // 投亲的：玛尔塔问是哪一家 → 而村里从此把你当"那家的人"
  {
    id: 'innkeeper_asks_which_family_you_came_for',
    meaning: '你是投亲的（`is(player, role:kinsman)`）：老板娘问你是哪一家的，而这村里从此有人把你当自己人',
    who: 'char:innkeeper',
    when: { heard: '{greet: at(player, loc:inn)}' },
    if: [
      { fact: 'is(player, role:kinsman)' },
      { fact: 'not asked_which_family(char:innkeeper)' },
    ],
    then: [
      {
        say: '{greet nod: at(player, loc:inn)}',
        to: 'player',
        text: '（她把手在围裙上擦了擦。）投亲？（她想了想。）我们这儿姓周的多。你是哪一家的？',
      },
      { now: 'asked_which_family(char:innkeeper)' },
      { now: 'claims_kin(player)' },
    ],
  },
  // 老周听说你是投亲的：他多看你一眼——**因为他自己是要走的人**
  {
    id: 'leaving_man_hears_you_came_for_kin',
    meaning: '你说了你是投亲的（`claims_kin`）：老周说话会近一点——**他自己是要离开的人，而你是刚来的**',
    who: 'char:leaving_man',
    when: { heard: '{greet: at(player, loc:village_road_north)}' },
    if: [
      { fact: 'claims_kin(player)' },
      { fact: 'not spoke_to_kin(char:leaving_man)' },
    ],
    then: [
      {
        say: '{greet nod: at(player, loc:village_road_north)}',
        to: 'player',
        text: '（他从车底下看了你一眼。）投亲的？（他把手在裤子上擦了擦。）那你比我强。我在这儿三代了，还是要走。',
      },
      { now: 'spoke_to_kin(char:leaving_man)' },
    ],
  },
  // 找人的：老柯说"说名字我就认得" → 而从此你可以问得更准
  {
    id: 'old_soldier_teaches_you_to_ask_by_name',
    meaning: '你是找人的（`is(player, role:seeker)`）：老柯说这村里的人他都认得——而你从此能问具体的名字',
    who: 'char:old_soldier',
    when: { heard: '{greet: at(player, loc:inn_back)}' },
    if: [
      { fact: 'is(player, role:seeker)' },
      { fact: 'not taught_to_ask_by_name(char:old_soldier)' },
    ],
    then: [
      {
        say: '{greet nod: at(player, loc:inn_back)}',
        to: 'player',
        text: '（他把酒壶放下。）找谁？（他往椅背上一靠。）说名字。这村里的人，我都认得。',
      },
      { now: 'taught_to_ask_by_name(char:old_soldier)' },
      { now: 'can_ask_after_a_name(player)' },
    ],
  },
]

for (const rule of rules) {
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) doc.rules[index] = rule
  else doc.rules.push(rule)
}

writeJsonAtomic(path, doc)
console.log(`三个身份各有了回报（共 ${doc.rules.length} 条）`)
