// **世界的变化也来自玩家没做什么。**
//
// 第一个实例：对岸那个等船的女人。
//   · 她想要一枚铜币（摆渡费），攒到八分了——**你给她一枚，她就能过去**；
//   · **你不给她，她也不会一直坐在那儿**：到第 20 拍她起身往上走，不等了。
//
// 她必须标 `active: true`，否则玩家不在对岸时她的规则不会跑——而"她什么时候放弃"
// 本来就不该取决于玩家在不在。
//
//   node tools/gen-inattention-rules.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const charsPath = new URL('../data/world/20_characters.json', import.meta.url)
const chars = JSON.parse(readFileSync(charsPath, 'utf8'))
const rulesPath = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(rulesPath, 'utf8'))

const GIVE_UP_AT = 20 // 第 20 拍她不再等了

// 1) 她会自己走动
if (chars.characters['char:waiting_woman']) {
  chars.characters['char:waiting_woman'].active = true
  writeFileSync(charsPath, JSON.stringify(chars, null, 2) + '\n')
}

// 2) "你给过她东西"→ 她算被帮过（原来的道谢那条加一个 now）
//    判"加过没有"只看 `then`：`if` 里本来就有一条 `not helped(...)`（第 3 步加的），
//    拿整条规则的字符串去 includes，会被自己那条条件骗过去，于是永远不再补 setter（a1-324）。
const thanks = doc.rules.find(rule => rule.id === 'thanks_waiting_woman_in_own_words')
const alreadySets = JSON.stringify(thanks?.then ?? []).includes('helped(')
if (thanks && !alreadySets) {
  thanks.then.push({ now: 'helped(char:waiting_woman)' })
}

// 3) 到点她就不等了
const giveUp = {
  id: 'waiting_woman_stops_waiting',
  meaning: `到第 ${GIVE_UP_AT} 拍还没人帮她：她起身往上走——**不是等玩家，是她自己的时间到了**`,
  who: 'char:waiting_woman',
  when: { tick: true },
  if: [
    { compare: 'step', of: 'world', op: '>=', to: GIVE_UP_AT },
    { fact: 'not helped(char:waiting_woman)' },
    { fact: 'not gave_up(char:waiting_woman)' },
  ],
  then: [
    { do: '$self: move(to=loc:riverbank)' },
    { now: 'gave_up(char:waiting_woman)' },
  ],
}

// 4) 到了新地方，谁碰上她，她就说为什么不等了
const tellsWhy = {
  id: 'waiting_woman_says_why_she_left',
  meaning: '她走了以后：谁在对岸碰到她，她说一句——**不解释命运，只说她不等了**',
  who: 'char:waiting_woman',
  when: { heard: '{greet: $what}' },
  if: [{ fact: 'gave_up(char:waiting_woman)' }],
  then: [{
    say: '{greet nod: $what}',
    to: 'player',
    text: '（她坐在一块石头上，包袱还在脚边。）不等了。八分攒了三年，船一年比一年少。我往上游走，走一天能到我娘家。',
  }],
}

// 5) 客栈里的人会提起她——**这件事在别处也有回声**
const gossips = {
  id: 'innkeeper_mentions_the_woman_who_stopped_waiting',
  meaning: '她走了以后，客栈里的人会提一句：世界的变化会传到别处',
  who: 'char:innkeeper',
  when: { heard: '{greet: $what}' },
  if: [{ fact: 'gave_up(char:waiting_woman)' }],
  then: [{
    say: '{greet nod: $what}',
    to: 'player',
    text: '（她一边擦杯子一边往外抬了抬下巴。）对岸那个等人的，前天走了。等三年了，说走就走了。',
  }],
}

let added = 0
for (const rule of [giveUp, tellsWhy, gossips]) {
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) doc.rules[index] = rule
  else { doc.rules.push(rule); added++ }
}

writeFileSync(rulesPath, JSON.stringify(doc, null, 2) + '\n')
console.log(`"没人帮她"这条路：${added} 条新规则；她标了 active；共 ${doc.rules.length} 条。`)
