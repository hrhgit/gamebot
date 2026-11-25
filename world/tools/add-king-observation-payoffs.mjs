// a3 写好了那四句的落点，我把它接成规则。
//
// 触发是"带着那个记号再见这个人"（`greet` + 记号 + 只说一次）。
//
//   node tools/add-king-observation-payoffs.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rules = [
  {
    id: 'li_asks_about_his_hand',
    meaning: '你碰过国王的手之后再见到莉：**她不看你的脸，看你的手**——而她承认她一直以为是自己记错了',
    who: 'char:maid',
    when: { heard: '{greet: $what}' },
    if: [
      { fact: 'noticed_the_kings_hand(player)' },
      { fact: 'not asked_li_about_his_hand(char:maid)' },
    ],
    then: [
      {
        say: '{greet nod: $what}',
        to: 'player',
        text: '（她看着你的手，没有看你的脸。）你碰过他了。（停了停。）……他的手是温的，对不对。我一直以为是我记错了。',
      },
      { now: 'asked_li_about_his_hand(char:maid)' },
    ],
  },
  {
    id: 'priest_asks_about_the_pulse',
    meaning: '试过国王的脉搏之后再见到布兰：他一直在数——**数到第三十七天就不数了**，而他说不出为什么',
    who: 'char:old_priest',
    when: { heard: '{greet: $what}' },
    if: [
      { fact: 'noticed_the_kings_pulse(player)' },
      { fact: 'not asked_the_priest_about_the_pulse(char:old_priest)' },
    ],
    then: [
      {
        say: '{greet nod: $what}',
        to: 'player',
        text: '跳的。（他没等你问。）……我知道它跳。我每天晚上都数。数到第三十七天就不数了。',
      },
      { now: 'asked_the_priest_about_the_pulse(char:old_priest)' },
    ],
  },
  {
    id: 'queen_admits_the_damp',
    meaning: '看过国王的脸（睫毛是湿的）之后再见到王后：**潮气是她带进去的**——而她每天换一次水，为了让屋子像有人在住',
    who: 'char:queen',
    when: { heard: '{greet: $what}' },
    if: [
      { fact: 'noticed_the_wet_lashes(player)' },
      { fact: 'not told_about_the_damp(char:queen)' },
    ],
    then: [
      {
        say: '{greet nod: $what}',
        to: 'player',
        text: '（她没有抬头。）潮气是我带进去的。（停了一下。）我每天换一次水。不是为了他——是为了让屋子里像有人在住。',
      },
      { now: 'told_about_the_damp(char:queen)' },
    ],
  },
]

for (const rule of rules) {
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) doc.rules[index] = rule
  else doc.rules.push(rule)
}

writeJsonAtomic(path, doc)
console.log(`四次观察有了三个落点（共 ${doc.rules.length} 条）`)
