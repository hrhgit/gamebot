// 地图通不通：从开局的岔口出发，哪些地方走不到。
//
// 为什么需要它：a2-play 报过一次“从大教堂·门前根本找不到去王后寝宫外的路”——
// 那一段的出口还在，**但没有人能走进来**。这种洞不会让任何检查变红：
// 每个地方自己都格式合法，只是**没有入口**。只有把整张图连起来看才看得见。
//
//   node checks/a1-map.mjs
import { readFileSync, readdirSync } from 'node:fs'
import { createGame } from '../engine/game.mjs'
import { whereIs, PLAYER } from '../engine/model.mjs'

const game = await createGame()
const world = game.world
const state = game.get(game.newGame(1))
const start = whereIs(state, PLAYER)

// 出口：`exits` 里每一项都是一个能去的地方
const nextOf = place => {
  const exits = place.exits ?? {}
  const list = []
  for (const [direction, exit] of Object.entries(exits)) {
    if (!exit) continue
    const to = typeof exit === 'string' ? exit : exit.to
    if (typeof to === 'string' && world.things.has(to)) list.push({ to, direction })
  }
  return list
}

const seen = new Set([start])
const queue = [start]
while (queue.length) {
  const here = queue.shift()
  const place = world.things.get(here)
  if (!place) continue
  for (const { to } of nextOf(place)) {
    if (seen.has(to)) continue
    seen.add(to)
    queue.push(to)
  }
}

const places = [...world.things.values()].filter(thing => thing.kind === 'loc')
const unreachable = places.filter(place => !seen.has(place.id))

// 有出口、但没有任何人走得到：最可疑的一类
const orphans = unreachable.filter(place => nextOf(place).length > 0)

console.log(`地图：${places.length} 个地方，从「${world.name(start)}」走得到 ${seen.size} 个。`)
if (unreachable.length) {
  console.log(`走不到的 ${unreachable.length} 个：`)
  for (const place of unreachable.slice(0, 12)) console.log(`  · ${world.name(place.id)}（${place.id}）`)
}
if (orphans.length) {
  console.log(`其中 ${orphans.length} 个自己有出口——它们不是死角，是没人能走进来的路。`)
}



// **地图按区块做**（新 DIRECTION）：一个区块里的地方，本来就该连成一片。
// 一个区块裂成两半，说明要么少一条路，要么那一格挂错了区块。
{
  const placeData = JSON.parse(readFileSync(new URL('../data/world/10_locations.json', import.meta.url), 'utf8')).locations ?? {}
  const byArea = new Map()
  for (const [id, place] of Object.entries(placeData)) {
    const area = place.area ?? '(没有区)'
    if (!byArea.has(area)) byArea.set(area, [])
    byArea.get(area).push(id)
  }
  const split = []
  for (const [area, cells] of byArea) {
    const inside = new Set(cells)
    const seen = new Set()
    const groups = []
    for (const cell of cells) {
      if (seen.has(cell)) continue
      const queue = [cell]
      seen.add(cell)
      const group = []
      while (queue.length) {
        const now = queue.shift()
        group.push(now)
        for (const exit of Object.values(placeData[now]?.exits ?? {})) {
          const next = typeof exit === 'string' ? exit : exit?.to
          if (!inside.has(next) || seen.has(next)) continue
          seen.add(next)
          queue.push(next)
        }
      }
      groups.push(group)
    }
    if (groups.length > 1) split.push({ area, groups })
  }
  console.log(`\n区块：${byArea.size} 个；裂成两半以上的：${split.length} 个`)
  for (const item of split.slice(0, 6)) {
    const sizes = item.groups.map(group => group.length).join(' + ')
    const sample = item.groups.slice(1).flat().slice(0, 3).map(id => placeData[id]?.name ?? id).join('、')
    console.log(`  · ${item.area}：${sizes}（孤立的是 ${sample}）`)
  }
}

// **关口靠什么**：新 DIRECTION 说关口是"掷骰、东西、交情、知不知道"的回报。
// 一道门的条件分四类数出来——**某一类变成 0，说明我们从来没绕着它设计过。**
{
  const placeData = JSON.parse(readFileSync(new URL('../data/world/10_locations.json', import.meta.url), 'utf8')).locations ?? {}
  const kinds = { 东西: 0, 知不知道: 0, 交情: 0, 做过的事: 0 }
  const bump = fact => {
    const spelled = String(fact ?? '')
    if (spelled.startsWith('holder(')) return (kinds.东西 += 1)
    if (spelled.startsWith('knows(')) return (kinds.知不知道 += 1)
    if (spelled.startsWith('likes(')) return (kinds.交情 += 1)
    return (kinds.做过的事 += 1)
  }
  for (const place of Object.values(placeData)) {
    for (const exit of Object.values(place.exits ?? {})) {
      if (typeof exit !== 'object' || !exit.gate) continue
      const list = Array.isArray(exit.gate.any) ? exit.gate.any : [exit.gate]
      for (const condition of list) if (condition) bump(condition.fact)
    }
  }
  console.log(`关口靠什么：东西 ${kinds.东西} ｜ 知不知道 ${kinds.知不知道} ｜ 交情 ${kinds.交情} ｜ 做过的事 ${kinds.做过的事}`)
  const missing = Object.entries(kinds).filter(([, count]) => count === 0).map(([name]) => name)
  if (missing.length) console.log(`  （这四类里一道都没有的：${missing.join('、')}——**不是错，是从来没绕着它设计过**）`)
}
// 每道门有几条过法：**新 DIRECTION 要的是"不能卡死、要有失败的路线"**。
// 一条过法的门不一定是错（等天黑、等某个事实，都能再试），所以要人看一眼——这里是报告。
{
  const gates = []
  // 用数据文件里的地方（`game.world.places` 是数组，`Object.entries` 会给出下标）
  const placeData = JSON.parse(readFileSync(new URL('../data/world/10_locations.json', import.meta.url), 'utf8')).locations ?? {}
  for (const [id, place] of Object.entries(placeData)) {
    for (const [direction, exit] of Object.entries(place.exits ?? {})) {
      if (typeof exit !== 'object' || !exit.gate) continue
      const ways = Array.isArray(exit.gate.any) ? exit.gate.any.length : 1
      gates.push({ id, direction, ways, gate: exit.gate })
    }
  }
  const narrow = gates.filter(gate => gate.ways < 2)
  console.log(`\n门：${gates.length} 道；只有一条过法的：${narrow.length} 道（看一眼：卡住了还有没有别的路）`)
  // 这里是**报告**不是判错：一条过法的门常常是对的（等天黑、等一个事实），所以不推 problems。
  if (narrow.length) {
    console.log(`  · 只有一条过法的门：${narrow.slice(0, 4).map(gate => `${placeData[gate.id]?.name ?? gate.id}往${gate.direction}`).join('、')}`)
  }
  for (const gate of narrow.slice(0, 10)) {
    const label = placeData[gate.id]?.name ?? gate.id
    console.log(`  · ${label} 往${gate.direction}：${JSON.stringify(gate.gate).slice(0, 70)}`)
  }
}
// 会走的人，和“按位置找他”的地方——
// 一个角色如果有 wander，那么任何按 `at(char:X, ...)` 断言他的规则/闸门/主线，
// 都会在一天里的某些时辰不成立。**这不是判错，是让人看一眼**：
// “你知道他会在别处吗？”
{
  const characters = JSON.parse(readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {}
  const movers = Object.entries(characters)
    .filter(([id, person]) => id !== 'player' && person.wander && Object.keys(person.wander).length)
    .map(([id]) => id)

  // 规则要按条看，才说得清“是哪一条在按位置断言他”
  const ruleById = []
  for (const file of ['characters', 'talk_fallback']) {
    try {
      const data = JSON.parse(readFileSync(new URL(`../rules/${file}.json`, import.meta.url), 'utf8'))
      for (const rule of data.rules ?? []) ruleById.push({ where: `rules/${file}.json`, rule })
    } catch { /* 没有就跳过 */ }
  }

  const sources = []
  for (const file of ['characters', 'talk_fallback']) {
    try {
      sources.push({ where: `rules/${file}.json`, text: readFileSync(new URL(`../rules/${file}.json`, import.meta.url), 'utf8') })
    } catch { /* 没有这个文件就跳过 */ }
  }
  try { sources.push({ where: 'story/base.json', text: readFileSync(new URL('../story/base.json', import.meta.url), 'utf8') }) } catch { /* */ }
  for (const file of readdirSync(new URL('../data/world', import.meta.url)).filter(name => name.endsWith('.json'))) {
    sources.push({ where: `data/world/${file}`, text: readFileSync(new URL(`../data/world/${file}`, import.meta.url), 'utf8') })
  }

  console.log(`\n会走动的人：${movers.length} 个（${movers.map(id => world.name(id)).join('、') || '没有'}）`)
  const hits = []
  for (const id of movers) {
    for (const { where, rule } of ruleById) {
      const text = JSON.stringify({ when: rule.when, if: rule.if })
      if (!text.includes(`at(${id},`)) continue
      // **按位置 + 时辰** 是“我知道他什么时候在”；单独按位置才是“我以为他一直在”。
      const timed = (rule.if ?? []).some(condition => condition && condition.compare === 'hour')
      if (timed) continue
      // **一次性触发**（它自己设一个事实、又要求那个事实还不存在）不是“以为他一直在”：
      // 它只是“碰上了就说一次”，碰不上永远不说。
      const sets = (rule.then ?? []).map(effect => String(effect.now ?? '')).filter(Boolean)
      const locked = sets.some(fact => (rule.if ?? []).some(condition => String(condition.fact ?? '') === `not ${fact}`))
      if (locked) continue
      hits.push(`${world.name(id)} ← 规则 ${rule.id}（没有限定时辰）`)
    }
    for (const source of sources) {
      if (source.where.startsWith('rules/')) continue
      if (source.text.includes(`at(${id},`)) hits.push(`${world.name(id)} 被按位置引用（${source.where}）`)
    }
  }
  if (hits.length) {
    console.log(`会走的人被按位置引用的地方：${hits.length} 处（看一眼：那些断言在一天里的某些时辰不成立）`)
    for (const line of hits.slice(0, 10)) console.log(`  · ${line}`)
  } else {
    console.log('没有人一边走动、一边被别人按位置断言——**这一条现在是空的，空就是它的价值**。')
  }
}

// 只把“有自己的出口却没人能走到”的算问题：纯装饰的小角落可以接受
process.exitCode = orphans.length ? 1 : 0
