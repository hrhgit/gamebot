// a3 说的对：`check_pulse` / `hold_hand` / `peer_face` 是**共用的动作**——
// 给动作加 `changes` 会让"摸任何人"都记成"摸了国王"。
// **落点该在一条 `saw` 规则上**，而 `saw` 抓得到 `on=char:king`。
//
//   node tools/add-king-observation-traces.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rules = [
  {
    id: 'touching_the_king_leaves_a_trace',
    meaning: '摸了国王的手、试了脉搏、凑近看了脸、叫了他的名字：**每一次都在玩家身上留一个记号**（给门口那个人答话用）',
    who: 'player',
    when: { saw: '$who: hold_hand(on=char:king)' },
    if: [{ fact: 'not noticed_the_kings_hand(player)' }],
    then: [{ now: 'noticed_the_kings_hand(player)' }],
  },
  {
    id: 'feeling_the_king_pulse_leaves_a_trace',
    meaning: '试过国王的脉搏：他还在跳',
    who: 'player',
    when: { saw: '$who: check_pulse(on=char:king)' },
    if: [{ fact: 'not noticed_the_kings_pulse(player)' }],
    then: [{ now: 'noticed_the_kings_pulse(player)' }],
  },
  {
    id: 'looking_at_the_kings_face_leaves_a_trace',
    meaning: '凑近看过国王的脸：睫毛是湿的，而这间屋子不该这么潮',
    who: 'player',
    when: { saw: '$who: peer_face(on=char:king)' },
    if: [{ fact: 'not noticed_the_wet_lashes(player)' }],
    then: [{ now: 'noticed_the_wet_lashes(player)' }],
  },
  {
    id: 'calling_the_kings_name_leaves_a_trace',
    meaning: '低声叫过他的名字：他没有应，而蜡烛晃了一下',
    who: 'player',
    when: { saw: '$who: call_name(on=char:king)' },
    if: [{ fact: 'not called_the_king_by_name(player)' }],
    then: [{ now: 'called_the_king_by_name(player)' }],
  },
]

for (const rule of rules) {
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) doc.rules[index] = rule
  else doc.rules.push(rule)
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`国王的四次观察现在有落点了（共 ${doc.rules.length} 条）`)
