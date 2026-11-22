// 支线的奖励有没有“人跟进”：**东西到手了，但它说话吗。**
//
// 主人这次要的是「支线要多，每条和主线连一处」。而“连一处”有两种：
//   · 它开了一道门（`ferries_free`、`can_rest_at`）——闸门会读；
//   · 它是一样**能拿去问人的东西**（记录、记数石）——得有一条规则因为它不一样。
//
// 这条查第二种：**凡是“某条规则把它塞进玩家手里”的东西，都必须有另一条规则提到它**。
// 只有玩家拿在手上、翻得开、却没有任何人因为它说一句别的——那就是“东西到手了，什么也没发生”。
//
//   node checks/a1-rewards.mjs
import { readFileSync } from 'node:fs'

const rules = [
  ...JSON.parse(readFileSync(new URL('../rules/characters.json', import.meta.url), 'utf8')).rules,
  ...JSON.parse(readFileSync(new URL('../rules/talk_fallback.json', import.meta.url), 'utf8')).rules,
]
const items = JSON.parse(readFileSync(new URL('../data/world/30_items.json', import.meta.url), 'utf8')).items
const nameOf = id => items[id]?.name ?? id

// 谁把东西塞进了玩家手里
const rewards = new Map()
for (const rule of rules) {
  for (const effect of rule.then ?? []) {
    const match = /^holder\((item:[a-z_]+), player\)$/.exec(String(effect.now ?? ''))
    if (!match) continue
    const list = rewards.get(match[1]) ?? []
    list.push(rule.id)
    rewards.set(match[1], list)
  }
}

// 谁提到过它（除了塞给玩家的那一条之外）
const mentionedBy = new Map()
for (const rule of rules) {
  const text = JSON.stringify({ when: rule.when, if: rule.if })
  for (const match of text.matchAll(/(item:[a-z_]+)/g)) {
    const list = mentionedBy.get(match[1]) ?? new Set()
    list.add(rule.id)
    mentionedBy.set(match[1], list)
  }
}

const loners = []
for (const [item, givers] of rewards) {
  const others = [...(mentionedBy.get(item) ?? [])].filter(id => !givers.includes(id))
  if (!others.length) loners.push({ item, givers })
}

console.log(`支线奖励：${rewards.size} 样东西被塞进玩家手里。`)
if (loners.length) {
  console.log(`\n拿到之后没有任何人因为它说别的话：${loners.length} 样`)
  for (const loner of loners) console.log(`  · ${nameOf(loner.item)}（${loner.item}；来自 ${loner.givers[0]}）`)
} else {
  console.log('每一样都有人跟进：有人因为它说别的、或者它开了一道门。')
}

process.exitCode = loners.length ? 1 : 0
