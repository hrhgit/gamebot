// 孤儿规则：**数据里那一句已经删了，而规则还在**。
//
// a3 抓到的样子：他撤掉 `thanks['char:grey_wolf']` 之后，`thanks_grey_wolf_in_own_words`
// 还留在 `rules/characters.json` 里——**它再也不会被触发，而没有任何检查会响**。
// 生成器是“只增/改、不删”的（`新增 0 条，更新 48 条`），所以删内容一定要有人跟一笔。
//
// 判据：生成出来的规则，它的 id 里带着“层 + 人”，**这个人在这层数据里必须还有话**。
//
//   node checks/a1-orphans.mjs
import { readFileSync, readdirSync } from 'node:fs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const characters = JSON.parse(readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {}
const rules = [
  ...JSON.parse(readFileSync(new URL('../rules/characters.json', import.meta.url), 'utf8')).rules,
  ...JSON.parse(readFileSync(new URL('../rules/talk_fallback.json', import.meta.url), 'utf8')).rules,
]

// 规则 id 前缀 → 数据里那一层的键（生成的规则都是从这些层来的）
const LAYERS = {
  thanks: 'thanks',
  greet: 'characters',
  farewell: 'characters',
  hands: 'hands',
  threatened: 'threatened',
  reaction: 'reactions',
  does_not_know: 'does_not_know',
  does_not_care: 'reactions',
  quest: 'quests',
  secret_tell: 'secret_tells',
  secret_answer: 'secret_answers',
  about_someone: 'characters',
}

// 这一层里有没有这个人 / 这条内容
const hasEntry = (layer, short, layerKey) => {
  const table = examples[layerKey]
  if (!table) return false
  const id = `char:${short}`
  if (table[id] !== undefined) return true
  // 有的层按人分组、句子里嵌在 lines 里
  if (Array.isArray(table)) return true // 数组层（比如 some lists）不做个体判断
  return false
}

const orphans = []
for (const rule of rules) {
  const id = String(rule.id ?? '')
  const match = /^([a-z_]+?)_([a-z0-9_]+?)_(in_own_words|about_someone|tells|answers|greets|farewell|thanks|hands|reacts)/.exec(id)
  if (!match) continue
  const [, head, short, kind] = match
  const layerKey = LAYERS[head]
  if (!layerKey) continue
  if (!characters[`char:${short}`]) {
    // 人都不在了：那这条规则一定没有主语
    orphans.push({ id, why: `世界数据里没有 char:${short}` })
    continue
  }
  const layer = examples[layerKey] ?? {}
  // 数据层里按人分组的，看这个人还在不在
  if (layer[`char:${short}`] !== undefined) continue
  // `characters` 层里是 {lines:[...]}，看这个人有没有话
  if (layerKey === 'characters') {
    const person = layer[`char:${short}`]
    if (person && (person.lines ?? []).length) continue
  }
  orphans.push({ id, why: `${layerKey} 层里已经没有 char:${short} 的话了` })
}


// **自给自足的规则**：它要求一个事实存在，而那个事实只有它自己在设。
// 这种规则**永远不会响**——除非别的规则也设同一个事实。
//
// 形状：`if: [{fact: "X"}]` + `then: [{now: "X"}]`，而全库没有别人设 X。
{
  const rulesAll = [
    ...JSON.parse(readFileSync(new URL('../rules/characters.json', import.meta.url), 'utf8')).rules,
    ...JSON.parse(readFileSync(new URL('../rules/talk_fallback.json', import.meta.url), 'utf8')).rules,
  ]
  const settersOf = new Map()
  for (const rule of rulesAll) {
    for (const effect of rule.then ?? []) {
      if (typeof effect.now !== 'string') continue
      const name = /([a-z_]+)\s*\(/.exec(effect.now)?.[1]
      if (!name) continue
      const list = settersOf.get(name) ?? []
      list.push(rule.id)
      settersOf.set(name, list)
    }
  }
  for (const name of readdirSync(new URL('../behaviors', import.meta.url)).filter(file => file.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(new URL(`../behaviors/${name}`, import.meta.url), 'utf8'))
    const walk = node => {
      if (Array.isArray(node)) return node.forEach(walk)
      if (!node || typeof node !== 'object') return
      if (typeof node.now === 'string') {
        const key = /([a-z_]+)\s*\(/.exec(node.now)?.[1]
        if (key) settersOf.set(key, [...(settersOf.get(key) ?? []), `行为:${name}`])
      }
      if (typeof node.set === 'string') settersOf.set(node.set, [...(settersOf.get(node.set) ?? []), `行为:${name}`])
      for (const value of Object.values(node)) walk(value)
    }
    walk(data)
  }
  const selfFed = []
  for (const rule of rulesAll) {
    for (const condition of rule.if ?? []) {
      const spelled = String(condition.fact ?? '')
      if (!spelled || spelled.startsWith('not ')) continue
      const name = /([a-z_]+)\s*\(/.exec(spelled)?.[1]
      if (!name) continue
      const setters = settersOf.get(name) ?? []
      if (!setters.length) continue
      if (setters.every(id => id === rule.id)) selfFed.push({ id: rule.id, fact: name })
    }
  }
  console.log(`\n自给自足的规则：${selfFed.length} 条（要求的事实只有它自己在设，永远不会响）`)
  if (selfFed.length) {
    for (const item of selfFed.slice(0, 8)) console.log(`  · ${item.id}（要的 ${item.fact} 只有它自己设）`)
  }
}

// **他永远到不了那个地方**：规则要 A 看见 B 被读/被拿/被动，而 B 摆在一个 A 永远不会去的地方。
// 这种规则不会响——**而它看起来和正常规则一模一样**（我刚在旧年志上踩过）。
//
// 判据：`saw: "$who: xxx(on=item:Y)"` 里 Y 的 `at`，不在 A 的 `at` ∪ `wander` 里。
{
  const itemsDoc = JSON.parse(readFileSync(new URL('../data/world/30_items.json', import.meta.url), 'utf8')).items ?? {}
  const charsDoc = JSON.parse(readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {}
  const placesOf = id => {
    const person = charsDoc[id]
    if (!person) return null
    const list = new Set([person.at, ...(Array.isArray(person.wander) ? person.wander : [])].filter(Boolean))
    return list
  }
  const stranded = []
  for (const rule of rules) {
    const saw = String(rule.when?.saw ?? '')
    const target = /on=(item:[a-z_]+)/.exec(saw)?.[1]
    if (!target) continue
    const itemAt = itemsDoc[target]?.at
    if (!itemAt) continue // 有持有人的不算（它会跟着人走）
    const places = placesOf(rule.who)
    if (!places) continue // 不是人（东西/地方）就没有“去不去得了”这回事
    if (places.has(itemAt)) continue
    stranded.push({ id: rule.id, who: rule.who, target, itemAt })
  }
  console.log(`\n他永远到不了那个地方：${stranded.length} 条（saw 等的事，那个人一辈子碰不到）`)
  if (stranded.length) {
    for (const item of stranded.slice(0, 8)) {
      console.log(`  · ${item.id}：${item.who} 不在 ${item.target} 所在的 ${item.itemAt}`)
    }
  }
}
// 走不到的兜底：**有这条规则，但今天没有任何人会触发它**
// （这个触发上，每个 trait:person 的人都已经有自己的规则了）。
// 不算错——留着是给以后新加的人兜底——但要说出来，不然下一个人会以为它是活的。
{
  const characters = JSON.parse(readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {}
  const persons = Object.entries(characters)
    .filter(([id, person]) => id !== 'player' && (person.traits ?? []).includes('person'))
    .map(([id]) => id)
  const own = new Map()
  for (const rule of rules) {
    if (String(rule.who).startsWith('trait:')) continue
    const trigger = JSON.stringify(rule.when?.heard ?? rule.when?.saw ?? '')
    if (trigger === '""') continue
    if (!own.has(trigger)) own.set(trigger, new Set())
    own.get(trigger).add(rule.who)
  }
  const stranded = []
  for (const rule of rules) {
    const trigger = JSON.stringify(rule.when?.heard ?? rule.when?.saw ?? '')
    if (trigger === '""') continue
    if (!String(rule.who).startsWith('trait:')) continue
    const covered = own.get(trigger) ?? new Set()
    const reachable = persons.filter(person => !covered.has(person))
    if (!reachable.length) stranded.push(rule.id)
  }
  // 反向：**标注说它走不到，而它现在走得到了**——标注过期了。
  const marked = rules.filter(rule => /走不到|没有人会走到/.test(String(rule.meaning ?? '')))
  const stale = []
  for (const rule of marked) {
    const trigger = JSON.stringify(rule.when?.heard ?? rule.when?.saw ?? '')
    const covered = own.get(trigger) ?? new Set()
    const reachable = persons.filter(person => !covered.has(person))
    if (reachable.length) stale.push({ id: rule.id, who: reachable.slice(0, 3).join('、'), count: reachable.length })
  }
  if (stale.length) {
    console.log(`\n标注过期：${stale.length} 条（meaning 里说“走不到”，其实已经走得到了）`)
    for (const item of stale) console.log(`  · ${item.id}——现在有 ${item.count} 个人会走到它（${item.who}…）`)
  }

  if (stranded.length) {
    console.log(`\n走不到的兜底：${stranded.length} 条（每个人自己都有同触发的规则，今天没人会用到它们）`)
    for (const id of stranded) console.log(`  · ${id}`)
  }
}

console.log(`孤儿规则：${orphans.length} 条（数据里的话删了，规则还挂着）`)
for (const item of orphans.slice(0, 15)) console.log(`  · ${item.id}——${item.why}`)
if (!orphans.length) console.log('没有孤儿规则。')
process.exitCode = orphans.length ? 1 : 0
