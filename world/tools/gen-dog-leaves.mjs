// **第二个"玩家没做什么也有结果"**：码头那条黄狗。
//
//   · 你给它面包 → 它跟着你（已有 `quest_dog_is_done`）。
//   · **你不给，它不会一直在码头等**：到第 28 拍，它自己走进林子找吃的去了。
//
// 和"等船的女人"同一个机制：`active: true` + `step` + "没被喂过"。
// 回声也一样：**码头的人会注意到它不在了**。
//
//   node tools/gen-dog-leaves.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const charsPath = new URL('../data/world/20_characters.json', import.meta.url)
const chars = JSON.parse(readFileSync(charsPath, 'utf8'))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const LEAVES_AT = 28

if (chars.characters['char:dog']) {
  chars.characters['char:dog'].active = true
  writeFileSync(charsPath, JSON.stringify(chars, null, 2) + '\n')
}

const RULES = [
  {
    id: 'dog_stops_waiting_on_the_wharf',
    meaning: `到第 ${LEAVES_AT} 拍还没人喂它：它自己走进林子里找吃的——**不等玩家**`,
    who: 'char:dog',
    when: { tick: true },
    if: [
      { compare: 'step', of: 'world', op: '>=', to: LEAVES_AT },
      { fact: 'not follows(player, char:dog)' },
      { fact: 'not left_the_wharf(char:dog)' },
    ],
    then: [
      { do: '$self: move(to=loc:pinewood_mouth)' },
      { now: 'left_the_wharf(char:dog)' },
    ],
  },
  {
    id: 'ferryman_notices_the_dog_is_gone',
    meaning: '狗走了以后，码头的人会提一句——**世界记住这件事**',
    who: 'char:ferryman',
    when: { heard: '{greet: $what}' },
    if: [{ fact: 'left_the_wharf(char:dog)' }],
    then: [{
      say: '{greet nod: $what}',
      to: 'player',
      text: '（他朝码头上看了一眼，那儿空着。）那条黄狗不在了。它要是不走，我还得管它一顿。',
    }],
  },
]

let added = 0
for (const rule of RULES) {
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) doc.rules[index] = rule
  else { doc.rules.push(rule); added++ }
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`黄狗那条：${added} 条新规则；它标了 active；共 ${doc.rules.length} 条。`)
