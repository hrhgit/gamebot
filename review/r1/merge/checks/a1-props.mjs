// 东西本身完不完整：**能读的有没有字、能拿的有没有描写、每样有没有名字。**
//
// 这些洞不会让任何别的检查变红——世界数据里每一样都“格式合法”，
// 只是玩家点「读上面的字」时什么也不出来，或者捡起一样东西时只看到一个名字。
//
//   node checks/a1-props.mjs
import { readFileSync } from 'node:fs'

const items = JSON.parse(readFileSync(new URL('../data/world/30_items.json', import.meta.url), 'utf8')).items
const locations = JSON.parse(readFileSync(new URL('../data/world/10_locations.json', import.meta.url), 'utf8')).locations ?? {}

const problems = []
let checked = 0

const descOf = thing => {
  const desc = thing.desc
  if (typeof desc === 'string') return desc.trim()
  if (desc && typeof desc === 'object') return String(desc.first ?? '').trim()
  return ''
}

for (const [id, thing] of Object.entries(items)) {
  checked++
  const traits = thing.traits ?? []
  const name = String(thing.name ?? '').trim()
  if (!name) problems.push(`${id} 没有名字——菜单上会出现一个空按钮`)
  if (!descOf(thing)) problems.push(`${name || id} 没有描写——玩家打量它的时候只有名字`)
  if (traits.includes('readable') && typeof thing.text !== 'string') {
    problems.push(`${name || id} 是 readable，但没有 text——点「读上面的字」什么也不会出来`)
  }
  if (traits.includes('portable') && !descOf(thing)) {
    problems.push(`${name || id} 能拿起来，但捡起来之后没有任何描写`)
  }
}

for (const [id, place] of Object.entries(locations)) {
  checked++
  const traits = place.traits ?? []
  if (!String(place.name ?? '').trim()) problems.push(`${id} 没有名字`)
  if (traits.includes('readable') && typeof place.text !== 'string') {
    problems.push(`${place.name || id} 是 readable，但没有 text`)
  }
}

console.log(`查了 ${checked} 样东西/地方（${Object.keys(items).length} 件东西、${Object.keys(locations).length} 个地方）。`)
for (const problem of problems.slice(0, 12)) console.log(`  问题：${problem}`)
console.log(problems.length ? `${problems.length} 个问题。` : '没有发现问题。')
process.exitCode = problems.length ? 1 : 0
