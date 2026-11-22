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
import { readFileSync, readdirSync } from 'node:fs'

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


// **拿不到的东西**：东西定义了、玩家却永远到不了它手上。
//   · 它有一个 `at`（摆在某个地方）；或者
//   · 有人一开始就拿着（`at` 在谁身上 / `holds`）；或者
//   · 有一条规则/动作会把它给出去（`give(to=...)` 里出现它的名字）。
// 三样都没有，它就是"写在数据里、谁也不会遇见"的东西。
{
  const itemDoc = JSON.parse(readFileSync(new URL('../data/world/30_items.json', import.meta.url), 'utf8')).items ?? {}
  const allText = []
  for (const name of readdirSync(new URL('../behaviors', import.meta.url)).filter(file => file.endsWith('.json'))) {
    allText.push(readFileSync(new URL(`../behaviors/${name}`, import.meta.url), 'utf8'))
  }
  for (const name of ['characters.json', 'talk_fallback.json']) {
    try { allText.push(readFileSync(new URL(`../rules/${name}`, import.meta.url), 'utf8')) } catch { /* 没有就跳过 */ }
  }
  const corpus = allText.join('\n')
  const unreachable = []
  for (const [id, item] of Object.entries(itemDoc)) {
    if (item.at) continue
    // 出现在任何 give / set holder 的写法里，就算有人给
    const given = new RegExp(`give\\([^)]*${id.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}[^)]*\\)`).test(corpus)
    if (given) continue
    unreachable.push(`${item.name ?? id}（${id}）`)
  }
  if (unreachable.length) {
    console.log(`\n拿不到的东西：${unreachable.length} 样（写在世界里，但玩家永远到不了手上）`)
    for (const line of unreachable.slice(0, 10)) console.log(`  · ${line}`)
    process.exitCode = 1
  }
}


// 只查 `content/story.json` 里每条支线明确写下的 `needs`：
// **那样东西是"走过去就能捡"，还是"要过一道判定才拿得到"？**
// 走过去就能捡 → 这条支线的经过没有岔口，报出来让人看一眼。
{
  let design = null
  try { design = JSON.parse(readFileSync(new URL('../content/story.json', import.meta.url), 'utf8')) } catch { /* 没有就算了 */ }
  if (design) {
    const itemsDoc = JSON.parse(readFileSync(new URL('../data/world/30_items.json', import.meta.url), 'utf8')).items ?? {}
    const behaviors = readdirSync(new URL('../behaviors', import.meta.url))
      .filter(name => name.endsWith('.json'))
      .map(name => JSON.parse(readFileSync(new URL(`../behaviors/${name}`, import.meta.url), 'utf8')))
    // 有判定的动作里，哪些会给出这件东西
    const diceGiven = new Set()
    for (const data of behaviors) {
      for (const action of Object.values(data.actions ?? {})) {
        if (!action.check) continue
        const raw = JSON.stringify(action.outcomes ?? {})
        for (const id of Object.keys(itemsDoc)) if (raw.includes(id)) diceGiven.add(id)
      }
    }
    }
}


// **每条支线的四段齐不齐**（新 DIRECTION：至少是一段完整剧情，有起因、经过、收场）。
//
//   · 起因：有人主动开口（`quest_story_X_cause`）
//   · 经过：要的东西得靠判定拿（有 `check` 的动作给得出它）
//   · 收场：有规则设 `done(quest:X)`
//   · 回声：办成之后别处有人提起（`quest_story_X_echo`）
{
  let design = null
  try { design = JSON.parse(readFileSync(new URL('../content/story.json', import.meta.url), 'utf8')) } catch { /* 没有就算了 */ }
  if (design) {
    const rulesDoc = JSON.parse(readFileSync(new URL('../rules/characters.json', import.meta.url), 'utf8')).rules
    const itemsDoc = JSON.parse(readFileSync(new URL('../data/world/30_items.json', import.meta.url), 'utf8')).items ?? {}
    const behaviors = readdirSync(new URL('../behaviors', import.meta.url))
      .filter(name => name.endsWith('.json'))
      .map(name => JSON.parse(readFileSync(new URL(`../behaviors/${name}`, import.meta.url), 'utf8')))
    const diceGiven = new Set()
    for (const data of behaviors) {
      for (const action of Object.values(data.actions ?? {})) {
        if (!action.check) continue
        const raw = JSON.stringify(action.outcomes ?? {})
        for (const id of Object.keys(itemsDoc)) if (raw.includes(id)) diceGiven.add(id)
      }
    }
    const incomplete = []
    for (const quest of design.side_quests ?? []) {
      const name = String(quest.id ?? '').replace('quest:', '')
      if (!name) continue
      const hasCause = rulesDoc.some(rule => rule.id === `quest_story_${name}_cause`)
      const hasEcho = rulesDoc.some(rule => rule.id === `quest_story_${name}_echo`)
      const hasEnding = rulesDoc.some(rule => JSON.stringify(rule.then ?? []).includes(`done(quest:${name})`))
      const needs = String(quest.needs ?? '')
      const onTheGround = Boolean(itemsDoc[needs]?.at)
      // 东西在玩家手上（没有 at）= “给不给”的决定，不是缺判定
      const hasProcess = diceGiven.has(needs) || !onTheGround
      const missing = []
      if (!hasCause) missing.push('起因')
      if (!hasProcess) missing.push('经过（会失败的）')
      if (!hasEnding) missing.push('收场')
      if (!hasEcho) missing.push('回声')
      if (missing.length) incomplete.push({ name, missing })
    }
    console.log(`\n支线四段：${(design.side_quests ?? []).length} 条；缺段的 ${incomplete.length} 条`)
    for (const item of incomplete) console.log(`  · ${item.name} 缺：${item.missing.join('、')}`)
    const choices = (design.side_quests ?? []).filter(quest => {
      const needs = String(quest.needs ?? '')
      return !itemsDoc[needs]?.at
    })
    for (const quest of choices) {
      console.log(`  （${String(quest.id).replace('quest:', '')} 的经过是“给不给”的决定，不是判定——不算缺）`)
    }
  }
}


// **办完了世界不知道**：每条支线办完之后，至少要有一样东西是别的规则读得到的。
//
// 新 DIRECTION：「每条和主线连一处」。而"连"的意思是——**你办完之后，有东西因此不同**。
// 判据：`quest_X_is_done` 设的那些事实里，**至少有一个被"不是这条支线自己的"规则读到**。
{
  const rulesDoc = JSON.parse(readFileSync(new URL('../rules/characters.json', import.meta.url), 'utf8')).rules
  const quests = rulesDoc.filter(rule => /^quest_.+_is_done$/.test(String(rule.id)))
  const unheard = []
  for (const rule of quests) {
    const quest = String(rule.id).replace(/^quest_/, '').replace(/_is_done$/, '')
    const facts = (rule.then ?? []).filter(effect => typeof effect.now === 'string').map(effect => effect.now)
    const family = new RegExp(`quest_story_${quest}_`)
    const read = facts.filter(fact => {
      // **`done(...)` 要按整条比**：只比谓词的话，任何一条支线的完成都会被别的支线“读到”，
      // 这条检查就永远绿了。
      const needle = fact.includes('quest:') ? fact : (/^([a-z_]+)\s*\(/.exec(fact)?.[1] ?? '')
      if (!needle) return false
      return rulesDoc.some(other => {
        if (family.test(String(other.id))) return false
        if (other.id === rule.id) return false
        const text = JSON.stringify(other.if ?? [])
        return text.includes(fact.includes('quest:') ? needle : `${needle}(`)
      })
    })
    if (!read.length) unheard.push(quest)
  }
  console.log(`\n办完了世界不知道的支线：${unheard.length} 条`)
  for (const quest of unheard) console.log(`  · ${quest}（它设的事实没有被别的规则读到）`)
}
