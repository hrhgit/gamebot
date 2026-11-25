// a3 的两条“证据自己说话” + 短刃有人跟进（a1-rewards 的红点）。
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rules = [
  {
    id: 'healer_notes_say_the_37_days',
    meaning: '一个人翻御医的记录：三十七天同一句话，读到“这不是病”',
    who: 'item:healer_notes',
    when: { saw: 'player: read(on=$self)' },
    if: [{ fact: 'not knows(player, secret:kings_sleep)' }],
    then: [
      {
        say: '{tell: knows(player, secret:kings_sleep)}',
        to: 'player',
        narration: true,
        text: '（字越往后越潦草，最后几页几乎只有一道横线。你在最后一页停住：三十七天，同一句话。）这不是病。这是有人在等一个日子。',
      },
      { now: 'knows(player, secret:kings_sleep)' },
    ],
  },
  {
    id: 'tally_stone_has_21_marks',
    meaning: '一个人翻记数石：二十一道，背面有一道刻到一半',
    who: 'item:tally_stone',
    when: { saw: 'player: read(on=$self)' },
    if: [{ fact: 'not knows(player, secret:barrow_battle)' }],
    then: [
      {
        say: '{tell: knows(player, secret:barrow_battle)}',
        to: 'player',
        narration: true,
        text: '二十一道横杠，每一道都刻得很深。（背面有一道新的，很浅，像是刻到一半停了。）到此为止。他数不下去了。',
      },
      { now: 'knows(player, secret:barrow_battle)' },
    ],
  },
  {
    id: 'smith_recognises_her_last_blade',
    meaning: '玩家身上带着她那把握手的短刃：她认得自己收火收急的那一道细纹',
    who: 'char:smith',
    when: { heard: '{greet: $what}' },
    if: [{ fact: 'holder(item:short_blade, player)' }],
    then: [
      {
        say: '{greet nod: $what}',
        to: 'player',
        text: '她先看的是你的手，不是你的人。「那道细纹还在。」她说。「收火收急了。用坏了拿来，我再磨一次。」',
      },
    ],
  },
]

let added = 0
let replaced = 0
for (const rule of rules) {
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) { doc.rules[index] = rule; replaced++ } else { doc.rules.push(rule); added++ }
}

writeJsonAtomic(path, doc)
console.log(`新增 ${added} 条、更新 ${replaced} 条，共 ${doc.rules.length} 条规则。`)
