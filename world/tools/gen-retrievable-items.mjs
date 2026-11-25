// 复核第 76 条：「王室的信和税簿没有确认能拿到」。
//
// 这两样东西**本来就有人拿着**：
//   · `item:royal_letter`  holder: char:royal_healer（御医替王子留着的信）
//   · `item:tax_ledger`    holder: char:tax_collector（税吏手上那本）
//
// 但拿着不等于给得出来——**玩家问他要，他只会摇头**。所以补两条：
// **请求他把东西交给你时，他给**（不是白给：信是他藏了二十年的，税簿是官物）。
//
//   node tools/gen-retrievable-items.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const GIVERS = [
  {
    id: 'royal_healer_gives_the_letter_when_asked',
    who: 'char:royal_healer',
    thing: 'item:royal_letter',
    text: '（他把信从内襟里抽出来，没有马上给你，先捏了一下。）……我留着它，是因为我不知道该给谁。（他递过来。）现在你拿着吧。',
  },
  {
    id: 'tax_collector_gives_the_ledger_when_asked',
    who: 'char:tax_collector',
    thing: 'item:tax_ledger',
    text: '（他按住簿子，先看了你一眼。）……你要看就看。别问我为什么后面那页没了，我不知道是谁撕的。',
  },
]

let added = 0
for (const giver of GIVERS) {
  const rule = {
    id: giver.id,
    meaning: `复核：${giver.thing} 有人拿着却给不出来——请求他把东西交给你，他给`,
    who: giver.who,
    when: { heard: `{request: $self: take(thing=${giver.thing})}` },
    if: [{ fact: `holder(${giver.thing}, $self)` }],
    then: [
      { say: `{agree nod: $self: give(to=$speaker, thing=${giver.thing})}`, to: '$speaker', text: giver.text },
      { do: `$self: give(to=$speaker, thing=${giver.thing})` },
    ],
  }
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) doc.rules[index] = rule
  else { doc.rules.push(rule); added++ }
}

writeJsonAtomic(path, doc)
console.log(`"拿着但给不出来"补了 ${added} 条规则（共 ${doc.rules.length} 条）`)
