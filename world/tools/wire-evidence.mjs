// 把支线的“物证”变成能拿去问人的东西（a3 提的路子：今天就通，不用等引擎）。
//
// 一个人读那份记录，读得出字、读不出意义——**所以他得拿给懂的人看。**
//
//   node tools/wire-evidence.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rules = [
  {
    id: 'priest_reads_the_healers_notes',
    meaning: '把御医的记录给神父看：他自己翻出来，说出“这不是病”',
    who: 'char:old_priest',
    when: { saw: 'give(to=$self, thing=item:healer_notes)' },
    if: [{ fact: 'not knows(player, secret:kings_sleep)' }],
    then: [
      {
        say: '{tell: knows(char:old_priest, secret:kings_sleep)}',
        to: 'player',
        narration: true,
        text: '（他翻得很慢，一页一页。翻到一半停下来，往回翻了两页。）「……三十七天，一天都没变。」（他把本子合上。）「这不是病。这是有人在等一个日子。」',
      },
      { now: 'knows(player, secret:kings_sleep)' },
      { now: 'knows(char:old_priest, secret:kings_sleep)' },
    ],
  },
  {
    id: 'ghost_soldier_reads_his_own_tally',
    meaning: '把记数石给鬼兵看：他认得自己刻的那二十一道',
    who: 'char:ghost_soldier',
    when: { saw: 'give(to=$self, thing=item:tally_stone)' },
    if: [{ fact: 'not knows(player, secret:barrow_battle)' }],
    then: [
      {
        say: '{tell: knows(char:ghost_soldier, secret:barrow_battle)}',
        to: 'player',
        narration: true,
        text: '（他低头看着那块石头，看了很久。）「……二十一。我数到二十一就没再数了。」（他把石头翻过来，指腹在那道浅的上面停了一下。）「这一道不是我刻的。」',
      },
      { now: 'knows(player, secret:barrow_battle)' },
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
console.log(`物证能拿去问人：新增 ${added} 条、更新 ${replaced} 条，共 ${doc.rules.length} 条规则。`)
