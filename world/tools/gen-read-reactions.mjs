// 把 `content/read_reactions.json` 接成规则。
//
// 两种触发：
//   · `reading`：读的当时他就在旁边 → `saw: "$who: read(on=item:X)"`
//   · `later`  ：读的时候他不在 → 需要一条"读过"的记录，而**引擎现在不记这个**
//               （`read` 是事件，只进在场角色的记忆）。所以 `later` 那几条
//               **等 a2 给引擎加一个 `read_by(player, item:X)` 的事实**再接。
//
//   node tools/gen-read-reactions.mjs
import { readFileSync, existsSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const specPaths = [
  new URL('../content/read_reactions.json', import.meta.url),
  new URL('../content/read_reactions2.json', import.meta.url),
].filter(existsSync)
if (!specPaths.length) { console.log('还没有 content/read_reactions*.json'); process.exit(0) }

// 两份 spec 一起读，按 (item, who) 去重——不然同一条会生成两条同拍规则（a3 报的）。
const seenPairs = new Set()
const rawReactions = []
for (const specPath of specPaths) {
  const doc = JSON.parse(readFileSync(specPath, 'utf8'))
  for (const reaction of doc.reactions ?? []) {
    const pair = `${reaction.item}| ${reaction.who}`.replace('| ', '|')
    if (seenPairs.has(pair)) { console.log(`  跳过重复：${reaction.item} ← ${reaction.who}（两份 spec 里都有）`); continue }
    seenPairs.add(pair)
    rawReactions.push(reaction)
  }
}
const spec = { reactions: rawReactions }
// 同一样东西被几个人分别接话：默认的 id / fact 会撞，撞了就给谁加谁的后缀。
const itemCount = new Map()
// 只数**没有显式 id/fact** 的条目：显式命名的（比如老周那条）已经自己起好名字，不该逼别人加后缀。
for (const reaction of spec.reactions) {
  if (reaction.id || reaction.fact) continue
  itemCount.set(reaction.item, (itemCount.get(reaction.item) ?? 0) + 1)
}
const suffixFor = reaction => {
  if ((itemCount.get(reaction.item) ?? 0) <= 1) return ''
  return `_${String(reaction.who).replace('char:', '')}`
}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))
// 每个人通常在哪一格：`later` 那条要加"玩家现在也在这儿"的条件，不然他会在别处开口。
const people = JSON.parse(readFileSync(new URL('../content/people.json', import.meta.url), 'utf8')).characters
const placeOf = new Map(people.map(person => [person.id, person.at]))

let added = 0
const skipped = []

// 生成源里已经没有的 read_reaction_* 要清掉——不然"撤掉一条"变成手工删（a3 报的）。
const wanted = new Set((spec.reactions ?? []).map(reaction => `read_reaction_${String(reaction.item ?? '').replace('item:', '')}`))
const before = doc.rules.length
const referenced = new Set()
for (const rule of doc.rules) {
  if (String(rule.id).startsWith('read_reaction_')) continue
  for (const condition of rule.if ?? []) {
    const text = String(condition.fact ?? '')
    const hit = text.match(/^(?:not )?([a-z_]+)\(/)
    if (hit) referenced.add(hit[1])
  }
}
doc.rules = doc.rules.filter(rule => {
  if (!String(rule.id).startsWith('read_reaction_')) return true
  if (wanted.has(rule.id)) return true
  const sets = (rule.then ?? []).map(effect => String(effect.now ?? '')).join(' ')
  const fact = sets.match(/^([a-z_]+)\(/)
  // 别处还在读他设的事实：留着（先别把别人的条件变成死条件）
  return fact ? referenced.has(fact[1]) : false
})
const removed = before - doc.rules.length

for (const reaction of spec.reactions ?? []) {
  const item = String(reaction.item ?? '')
  const who = String(reaction.who ?? '')
  if (!item || !who || !reaction.says) { skipped.push(`${item || '?'}（缺东西/人/话）`); continue }

  const short = item.replace('item:', '')
  const later = reaction.when === 'later'
  // 同一样东西可能被两个人分别接话：允许 spec 给 id / fact 起不同的名字。
  const suffix = reaction.id ?? reaction.fact ? '' : suffixFor(reaction)
  const id = reaction.id ?? `read_reaction_${short}${suffix}`
  const factName = reaction.fact ?? `spoke_about_${short}${suffix}`

  // `later` 的触发不是"打招呼"，是**玩家看他一眼**：
  // 招呼那一拍竞争太凶（新闻句常有 3–4 个条件，这条只有 2 个，永远抢不到）；
  // 打量是玩家的主动动作，抢的人少，而且"你打量他、他想起你读过那东西"正像人。
  // 再加一条"玩家此刻也在他那一格"，免得他隔着半个村子开口。
  const place = placeOf.get(who)
  const laterConditions = [{ fact: `read(player, ${item})` }, { fact: `not ${factName}($self)` }]
  if (later && place) laterConditions.push({ fact: `at(player, ${place})` })

  const rule = {
    id,
    meaning: later
      ? `读过「${short}」之后再打量 ${who}：他想起你读过那样东西，说一句（${reaction.note ?? '不解释文字，只说他的想法'}）`
      : `读了「${short}」的时候 ${who} 在旁边：他开口说一句（${reaction.note ?? '不解释文字，只说他的想法'}）`,
    who,
    when: later ? { saw: '$who: look(on=$self)' } : { saw: `$who: read(on=${item})` },
    if: later ? laterConditions : [{ fact: `not ${factName}($self)` }],
    then: [
      later
        ? { say: '{tell: $who: look(on=$self)}', to: 'player', text: reaction.says, narration: true }
        : { say: `{tell: $who: read(on=${item})}`, to: '$who', text: reaction.says, narration: true },
      { now: `${factName}($self)` },
    ],
  }
  const index = doc.rules.findIndex(r => r.id === rule.id)
  if (index >= 0) doc.rules[index] = rule
  else { doc.rules.push(rule); added++ }
}

writeJsonAtomic(path, doc)
console.log(`读完有人开口：接上 ${added} 条（共 ${doc.rules.length} 条）；清掉过期的 ${removed} 条`)
for (const note of skipped) console.log(`  跳过：${note}`)
