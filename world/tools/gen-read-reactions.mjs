// 把 `content/read_reactions.json` 接成规则。
//
// 两种触发：
//   · `reading`：读的当时他就在旁边 → `saw: "$who: read(on=item:X)"`
//   · `later`  ：读的时候他不在 → 需要一条"读过"的记录，而**引擎现在不记这个**
//               （`read` 是事件，只进在场角色的记忆）。所以 `later` 那几条
//               **等 a2 给引擎加一个 `read_by(player, item:X)` 的事实**再接。
//
//   node tools/gen-read-reactions.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const specPath = new URL('../content/read_reactions.json', import.meta.url)
if (!existsSync(specPath)) { console.log('还没有 content/read_reactions.json'); process.exit(0) }

const spec = JSON.parse(readFileSync(specPath, 'utf8'))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

let added = 0
const skipped = []

for (const reaction of spec.reactions ?? []) {
  const item = String(reaction.item ?? '')
  const who = String(reaction.who ?? '')
  if (!item || !who || !reaction.says) { skipped.push(`${item || '?'}（缺东西/人/话）`); continue }

  const short = item.replace('item:', '')
  const later = reaction.when === 'later'
  const id = `read_reaction_${short}`


  const rule = {
    id,
    meaning: `读了「${short}」的时候 ${who} 在旁边：他开口说一句（${reaction.note ?? '不解释文字，只说他的想法'}）`,
    who,
    when: later ? { heard: '{greet: $what}' } : { saw: `$who: read(on=${item})` },
    // `later`：引擎现在会记 `read(player, item:X)`（a2 加的），而当时不在场的人靠这个知道
    if: later
      ? [{ fact: `read(player, ${item})` }, { fact: `not spoke_about_${short}($self)` }]
      : [{ fact: `not spoke_about_${short}($self)` }],
    then: [
      later
        ? { say: '{greet nod: $what}', to: 'player', text: reaction.says }
        : { say: `{tell: $who: read(on=${item})}`, to: '$who', text: reaction.says, narration: true },
      { now: `spoke_about_${short}($self)` },
    ],
  }
  const index = doc.rules.findIndex(r => r.id === rule.id)
  if (index >= 0) doc.rules[index] = rule
  else { doc.rules.push(rule); added++ }
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`读完有人开口：接上 ${added} 条（共 ${doc.rules.length} 条）`)
for (const note of skipped) console.log(`  跳过：${note}`)
