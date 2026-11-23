import { readFileSync } from 'node:fs'
const world = JSON.parse(readFileSync('data/world/10_locations.json', 'utf8'))
const locs = world.locations ?? world
const byId = new Map(Object.entries(locs))
const name = id => byId.get(id)?.name ?? id
const idOf = n => [...byId.keys()].find(id => name(id) === n)
const exitsOf = id => Object.entries(byId.get(id)?.exits ?? {}).map(([dir, target]) => [dir, String(target)])
const route = (fromName, toName) => {
  const start = idOf(fromName), goal = idOf(toName)
  if (!start || !goal) return null
  const queue = [[start, []]]; const seen = new Set([start])
  while (queue.length) {
    const [here, sofar] = queue.shift()
    if (here === goal) return sofar
    for (const [dir, target] of exitsOf(here)) {
      if (seen.has(target)) continue
      seen.add(target); queue.push([target, [...sofar, dir]])
    }
  }
  return null
}
const dirMap = { north: 'north', south: 'south', east: 'east', west: 'west' }
const toMoves = (dirs, notes) => dirs.map((d, i) => `move:${dirMap[d]}`)
const a = route('柳渡·岔口', '银冠堡·外庭')
const b = route('银冠堡·外庭', '黑松林·洼地')
const c = route('黑松林·洼地', '银冠堡·外庭')
const d = route('银冠堡·外庭', '王后寝宫外')
console.log(JSON.stringify({ toOuter: a, toHollow: b, back: c, toDoor: d }))
