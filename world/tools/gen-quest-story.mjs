// 把 `content/story.json` 里写好的支线三段接成规则——**a3 写词，这里出条件。**
//
// 现在只接两段（**起因**和**回声**）：
//   · 起因：那个人主动开口（active 的人按世界钟，不等玩家问）；
//   · 回声：办成之后，别处有人提起——让"办完了"留在世界上。
//
// **"经过"那一段（岔口、掷骰、另一条路）牵涉动作数据，等 a3 的 behaviors 落地再接。**
//
//   node tools/gen-quest-story.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const design = JSON.parse(readFileSync(new URL('../content/story.json', import.meta.url), 'utf8'))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))
const people = (() => {
  try {
    return JSON.parse(readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {}
  } catch { return {} }
})()
const echoPlace = who => people[who]?.at ?? null

// 「char:innkeeper（玛尔塔）或 char:fisherman（老塞）」→ 取第一个 char:id
const idOf = text => (String(text ?? '').match(/char:[a-z_]+/) ?? [])[0] ?? null

let added = 0
let skipped = []

for (const quest of design.side_quests ?? []) {
  const beats = quest.beats ?? {}
  const name = String(quest.id ?? '').replace('quest:', '')
  if (!name) continue
  const done = `done(quest:${name})`
  // 起因那句说的是这条支线自己要的那样东西（不是写死的铁箍）
  const needs = String(quest.needs ?? 'item:iron_band')

  // 起因
  const cause = beats['起因']
  const causeWho = idOf(quest.who ?? cause?.who)
  if (cause?.says && causeWho) {
    const rule = {
      id: `quest_story_${name}_cause`,
      meaning: `支线「${name}」的起因：${causeWho} 主动开口（${cause.when ?? '不等玩家问'}）`,
      who: causeWho,
      when: { tick: true },
      if: [
        { compare: 'stage_index', of: 'story:main', op: '<=', to: 1 },
        { fact: `not brought_up(${causeWho}, quest:${name})` },
        { fact: `not ${done}` },
        ...(cause.requires_item ? [{ fact: `holder(${needs}, player)` }] : []),
        { fact: 'at(player, $where)' },
        { fact: 'at($self, $where)' },
      ],
      then: [
        { say: `{tell: wants($self, ${needs})}`, to: 'player', text: cause.says },
        { now: `brought_up(${causeWho}, quest:${name})` },
      ],
    }
    const index = doc.rules.findIndex(item => item.id === rule.id)
    if (index >= 0) doc.rules[index] = rule
    else { doc.rules.push(rule); added++ }
  } else {
    skipped.push(`${name} 的起因（缺文本或人）`)
  }

  // 回声
  const echo = beats['回声']
  const echoWho = idOf(echo?.who)
  if (echo?.says && echoWho) {
    const place = echoPlace(echoWho)
    const rule = {
      id: `quest_story_${name}_echo`,
      meaning: `支线「${name}」的回声：办成之后，${echoWho} 提起这件事`,
      who: echoWho,
      // **回声接住的是“你报了个地方”**：`{greet: at(player, $place)}` 的 specificity 是 0，
      // 而 `{greet: $what}` 是 −1——乘 1000 之后差 1000，回声就压过那些“状态提醒”。
      // 而这也是内容上对的：**你说你在哪儿，他才接一句“那他今天怎么样”。**
      when: { heard: place ? `{greet: at(player, ${place})}` : '{greet: $what}' },
      if: [{ fact: done }, { fact: `not echoed(quest:${name}, $self)` }],
      then: [
        { say: place ? `{greet nod: at(player, ${place})}` : '{greet nod: $what}', to: 'player', text: echo.says },
        { now: `echoed(quest:${name}, $self)` },
      ],
    }
    const index = doc.rules.findIndex(item => item.id === rule.id)
    if (index >= 0) doc.rules[index] = rule
    else { doc.rules.push(rule); added++ }
  } else {
    skipped.push(`${name} 的回声（缺文本或人）`)
  }
}

writeJsonAtomic(path, doc)
console.log(`支线三段：${(design.side_quests ?? []).length} 条支线 → 新增 ${added} 条规则（共 ${doc.rules.length} 条）`)
for (const note of skipped) console.log(`  跳过：${note}`)
