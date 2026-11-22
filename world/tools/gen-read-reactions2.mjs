// 把 `content/read_reactions2.json` 接成规则（a3 的第二批：两条线索各两个人）。
//
// 和第一条生成器同一套形状：
//   · `reading`：`saw: "$who: read(on=item:X)"`
//   · `later`  ：greet + `read(player, item:X)`（a2 加的引擎事实）
// 各带“只说一次”的锁。
//
//   node tools/gen-read-reactions2.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const specPath = new URL('../content/read_reactions2.json', import.meta.url)
if (!existsSync(specPath)) { console.log('还没有 content/read_reactions2.json'); process.exit(0) }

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
  const person = who.replace('char:', '')
  const id = `read_reaction_${short}_${person}`

  const rule = {
    id,
    meaning: `读过「${short}」${later ? '之后再见' : '的时候'} ${who} ${later ? '提起' : '开口'}（${reaction.note ?? '不解释文字，只说他的想法'}）`,
    who,
    when: later ? { heard: '{greet: $what}' } : { saw: `$who: read(on=${item})` },
    if: later
      ? [{ fact: `read(player, ${item})` }, { fact: `not spoke_about_${short}_to_${person}($self)` }]
      : [{ fact: `not spoke_about_${short}_to_${person}($self)` }],
    then: [
      later
        ? { say: '{greet nod: $what}', to: 'player', text: reaction.says }
        : { say: `{tell: $who: read(on=${item})}`, to: '$who', text: reaction.says, narration: true },
      { now: `spoke_about_${short}_to_${person}($self)` },
    ],
  }

  const index = doc.rules.findIndex(r => r.id === rule.id)
  if (index >= 0) doc.rules[index] = rule
  else { doc.rules.push(rule); added++ }
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`第二批 read 反应：接上 ${added} 条（共 ${doc.rules.length} 条）`)
for (const note of skipped) console.log(`  跳过：${note}`)
