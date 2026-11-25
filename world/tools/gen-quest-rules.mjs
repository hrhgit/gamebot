// 把 a3 写的 `quests`（八条支线的“了了”那句话 + 奖励）接进规则。
//
// 触发统一是：`saw: $who: give(to=$self, thing=<needs>)`——把对的东西给对的人。
// 台词来自数据里的 `says`；**奖励是结构，得在这里一条条写**（数据里的 `reward` 是给人看的说明）。
//
// 支线的满足感和 `thanks` 不一样：`thanks` 是“收到了”，支线是“这件事了了”。
// 所以每一句里都有一个手上的动作把它处理掉（他把铁箍套上桨、她把铁锭塞进炉子）。
//
//   node tools/gen-quest-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const quests = examples.quests ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 每条支线“交东西之后世界变成什么样”。没写在这里的支线只说话、不改世界。
const rewards = {
  'quest:oar': [
    { now: 'ferries_free(player)' },
    { now: 'likes(char:ferryman, player)' },
  ],
  'quest:iron': [
    { now: 'holder(item:short_blade, player)' },
    { now: 'not holder(item:short_blade, char:smith)' },
    { now: 'likes(char:smith, player)' },
  ],
  'quest:letter': [
    { now: 'can_rest_at(char:innkeeper, player)' },
    { now: 'knows(player, secret:caravan_lost)' },
  ],
  'quest:notice': [
    { now: 'knows(player, secret:notice_back)' },
    { now: 'likes(char:child_ti, player)' },
  ],
  'quest:tally': [
    { now: 'holder(item:tally_stone, player)' },
    { now: 'stopped_counting(char:ghost_soldier)' },
  ],
  'quest:bone': [
    { now: 'knows(player, secret:contract_terms)' },
    { now: 'likes(char:witch, player)' },
  ],
  'quest:herb': [
    { now: 'holder(item:healer_notes, player)' },
    { now: 'not holder(item:healer_notes, char:royal_healer)' },
    { now: 'likes(char:royal_healer, player)' },
  ],
  'quest:dog': [
    { now: 'follows(player, char:dog)' },
    { now: 'likes(char:dog, player)' },
  ],
}

let added = 0
let updated = 0
for (const [id, quest] of Object.entries(quests)) {
  if (!id.startsWith('quest:') || !quest?.who || !quest?.needs || !quest?.says) continue
  const short = id.split(':')[1]
  const rule = {
    id: `quest_${short}_is_done`,
    meaning: `${quest.reward ?? ''}`.trim() || `支线 ${id} 了了`,
    who: quest.who,
    when: { saw: `$who: give(to=$self, thing=${quest.needs})` },
    then: [
      // 整句只有一个括号动作（狗叼面包那种）是旁白；带台词的仍然加引号。
      { say: `{thank smile: $who: give(to=$self, thing=${quest.needs})}`, to: '$who', text: quest.says, ...(String(quest.says).trim().startsWith('（') && String(quest.says).trim().endsWith('）') ? { narration: true } : {}) },
      ...(rewards[id] ?? []),
      { now: `done(${id})` },
    ],
  }
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
}

writeJsonAtomic(path, doc)
console.log(`支线：新增 ${added} 条，更新 ${updated} 条，共 ${doc.rules.length} 条规则。`)
