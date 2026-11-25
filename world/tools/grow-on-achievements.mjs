// 给“做成一件事”的地方加上成长：办成一条支线、想通国王为什么不醒、说服王后让路。
//
// 规则：
//   · **只认“做成一件事”**，不认砍了多少刀；
//   · 每条路涨 1 点，**属性上限 5**（`numbers/base.json` 里的 attribute_range），到顶就不再涨；
//   · 涨的时候给玩家一句人话（“你觉得自己比刚才稳了”），**不是“力量+1”**；
//   · 涨过就记一笔事实（`grew(player, <属性>, <哪一个>`），防止同一条路反复涨。
//
// 属性由我来分配，a3 可以改——只要一句话说得通：这件事练的是哪一样。
//
//   node tools/grow-on-achievements.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 哪件事练哪一样；narration 是玩家看到的那一句
const GROWTH = [
  { rule: 'quest_oar_is_done', fact: 'done(quest:oar)', attribute: 'charm', key: 'oar', text: '你觉得自己说话比刚才有分量了。' },
  { rule: 'quest_iron_is_done', fact: 'done(quest:iron)', attribute: 'strength', key: 'iron', text: '你握了握拳，觉得手里比来时稳。' },
  { rule: 'quest_letter_is_done', fact: 'done(quest:letter)', attribute: 'agility', key: 'letter', text: '你想：夜里的路，你其实走得比谁都熟。' },
  { rule: 'quest_notice_is_done', fact: 'done(quest:notice)', attribute: 'wits', key: 'notice', text: '告示上的字在脑子里重新排了一遍——你看懂了它想藏什么。' },
  { rule: 'quest_tally_is_done', fact: 'done(quest:tally)', attribute: 'wits', key: 'tally', text: '你数清了一样东西，这种感觉留在手里。' },
  { rule: 'quest_dog_is_done', fact: 'done(quest:dog)', attribute: 'charm', key: 'dog', text: '你忽然明白，跟不说话的活物打交道也是一门本事。' },
  { rule: 'quest_herb_is_done', fact: 'done(quest:herb)', attribute: 'wits', key: 'herb', text: '那些脉、息、温、色的说法，你记住了。' },
  { rule: 'quest_bone_is_done', fact: 'done(quest:bone)', attribute: 'strength', key: 'bone', text: '你扛着那东西走了很远，胳膊却比来时轻松。' },
  { rule: 'old_priest_confesses_at_the_cause', fact: 'knows(player,secret:kings_sleep)', attribute: 'wits', key: 'truth', text: '几件原本不相干的事在你脑子里对上了——你知道自己该往哪儿走了。' },
  { rule: 'secret_kings_sleep_told_to_queen', fact: 'queen_lets_you_in(player)', attribute: 'agility', key: 'queen', text: '你从她让开的那道缝里过去，脚步比你以为的轻。' },
]

let grown = 0
for (const item of GROWTH) {
  const rule = doc.rules.find(entry => entry.id === item.rule)
  if (!rule) { console.log('跳过（没有这条规则）：', item.rule); continue }
  const then = rule.then ?? []
  const already = JSON.stringify(then).includes(`grew(player, once:${item.key})`)
  if (already) continue
  then.push({ add: item.attribute, of: 'player', by: 1 })
  then.push({ say: `{tell: ${item.fact}}`, to: 'player', narration: true, text: item.text })
  then.push({ now: `grew(player, once:${item.key})` })
  rule.then = then
  grown++
}

writeJsonAtomic(path, doc)
console.log(`成长：给 ${grown} 个里程碑加了属性成长（charm / strength / agility / wits 各有路）。`)
