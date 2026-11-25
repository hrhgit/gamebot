// **世界问他"你是来干什么的"，他自己回答**——LIGHT 里那些人一开口就盘问来意。
//
// 三条链：
//   1. 小蒂问一次（`asked_what_you_are_here_for`）；
//   2. 玩家用 `{tell: is(player, role:X)}` 说一句（`role:messenger` / `kinsman` / `seeker`）；
//   3. 小蒂接一句具体的话，而**那句话从此刻起是事实**（`now: is(player, role:X)`）——
//      别人以后可以说"那个送信的"。
//
//   node tools/add-why-you-came.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const ask = {
  id: 'child_ti_asks_why_you_came',
  meaning: '小蒂问一次"你是来干什么的"——**世界问他，而动机由他自己给**',
  who: 'char:child_ti',
  when: { heard: '{greet: $what}' },
  if: [
    { fact: 'not asked_what_you_are_here_for(char:child_ti)' },
    { fact: 'not told_why_you_came(player)' },
  ],
  then: [
    {
      say: '{greet nod: $what}',
      to: 'player',
      text: '（她上下看你。）你是来干什么的？送信的？投亲的？还是来找人的？',
    },
    { now: 'asked_what_you_are_here_for(char:child_ti)' },
  ],
}

const answers = [
  {
    id: 'child_ti_hears_you_are_a_messenger',
    role: 'role:messenger',
    text: '送信？（她往前凑了一下。）邮车半个月才来一趟。你要是送信的，那你走的那条路上，有没有看见一辆翻了的车？',
  },
  {
    id: 'child_ti_hears_you_came_for_kin',
    role: 'role:kinsman',
    text: '投亲？投谁？（她想了想。）我们这儿姓周的多，姓别的少。',
  },
  {
    id: 'child_ti_hears_you_are_looking_for_someone',
    role: 'role:seeker',
    text: '找谁？你找的人叫什么？（她把手里那根草绳绕了一圈。）说名字，我就知道在不在。',
  },
]

for (const answer of answers) {
  const rule = {
    id: answer.id,
    meaning: `玩家说自己是${answer.role.replace('role:', '')}：小蒂接一句具体的话，而那件事从此刻起是事实`,
    who: 'char:child_ti',
    when: { heard: `{tell: is(player, ${answer.role})}` },
    if: [{ fact: 'not told_why_you_came(player)' }],
    then: [
      { say: `{answer: is(player, ${answer.role})}`, text: answer.text },
      { now: `is(player, ${answer.role})` },
      { now: 'told_why_you_came(player)' },
    ],
  }
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) doc.rules[index] = rule
  else doc.rules.push(rule)
}

const askIndex = doc.rules.findIndex(item => item.id === ask.id)
if (askIndex >= 0) doc.rules[askIndex] = ask
else doc.rules.push(ask)

writeJsonAtomic(path, doc)
console.log(`"你是来干什么的"接好了（共 ${doc.rules.length} 条）`)
