// 探针：按一串选项走一遍，然后把关心的事实、计数、几个人的位置打出来。
// 用法：node tools/a3-probe-facts.mjs '["goto:loc:x","open:char:y","打量"]' zhou
import { createGame } from '../engine/game.mjs'
import { readFileSync, readdirSync } from 'node:fs'

const world = { locations: {}, items: {}, characters: {} }
for (const file of readdirSync('data/world').sort()) {
  const data = JSON.parse(readFileSync(`data/world/${file}`, 'utf8'))
  if (data.locations) Object.assign(world.locations, data.locations)
  if (data.items) Object.assign(world.items, data.items)
  if (data.characters) Object.assign(world.characters, data.characters)
}
const byName = new Map(Object.entries(world.locations).map(([id, loc]) => [loc.name, id]))
const exitTo = raw => (typeof raw === 'string' ? raw : raw?.to)
const locFrom = text => {
  for (const line of String(text ?? '').split('\n')) {
    const hit = /走到了([^。\n]+)/.exec(line)
    if (hit && byName.get(hit[1].trim())) return byName.get(hit[1].trim())
  }
  return null
}
const route = (from, to) => {
  const queue = [[from, []]]
  const seen = new Set([from])
  while (queue.length) {
    const [id, moves] = queue.shift()
    if (id === to) return moves
    for (const [dir, raw] of Object.entries(world.locations[id]?.exits ?? {})) {
      const next = exitTo(raw)
      if (next && world.locations[next] && !seen.has(next)) {
        seen.add(next)
        queue.push([next, [...moves, dir]])
      }
    }
  }
  return null
}

const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
let here = 'loc:village_road_fork'
const plan = JSON.parse(process.argv[2] ?? '[]')
const pattern = new RegExp(process.argv[3] ?? 'zhou')
const paging = ['idle', 'look']

for (const raw of plan) {
  if (raw.startsWith('goto:') || raw.startsWith('find:')) {
    const target = raw.startsWith('goto:') ? raw.slice(5) : (world.characters?.[raw.slice(5)]?.at ?? world.items?.[raw.slice(5)]?.at)
    const moves = route(here, target)
    if (!moves) { console.log(`没有路到 ${target}`); continue }
    for (const dir of moves) {
      const answer = game.handle({ op: 'choose', state, choice: `move:${dir}` })
      if (answer.state) state = answer.state
      here = locFrom(answer.text) ?? here
    }
    continue
  }
  const menu = game.handle({ op: 'choices', state })
  const picked = (menu.choices ?? []).find(c => c.id === raw) ?? (menu.choices ?? []).find(c => c.label === raw)
  if (!picked) { console.log(`没有 ${raw}；现在有：${(menu.choices ?? []).map(c => c.label).join(' / ')}`); continue }
  const answer = game.handle({ op: 'choose', state, choice: picked.id })
  if (answer.state) state = answer.state
  if (raw.startsWith('move:')) here = locFrom(answer.text) ?? here
}

void paging
const facts = game.get(state).facts
console.log('--- 相关事实')
for (const fact of facts) if (pattern.test(fact)) console.log('  ' + fact)
console.log('--- 数字')
console.log('  ' + JSON.stringify(game.get(state).numbers))
console.log('--- 脚下')
console.log('  ' + facts.filter(f => f.startsWith('at(player,')).join(' / '))
console.log('--- 几个人在哪')
for (const id of ['char:leaving_man', 'char:child_ti', 'char:innkeeper']) {
  console.log(`  ${id}: ${facts.filter(f => f.startsWith(`at(${id},`)).join(' / ') || '（没有 at 事实）'}`)
}
