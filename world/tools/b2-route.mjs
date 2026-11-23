import { readFileSync } from 'node:fs'
const world = JSON.parse(readFileSync('data/world/10_locations.json', 'utf8'))
const locs = world.locations ?? world
const byId = new Map(Object.entries(locs))
const name = id => byId.get(id)?.name ?? id
const exits = id => Object.entries(byId.get(id)?.exits ?? {}).map(([dir, target]) => [dir, String(target)])

const start = [...byId.keys()].find(id => name(id) === '银冠堡·外庭')
const goal = [...byId.keys()].find(id => name(id) === '黑松林·洼地')
console.log('起点', start, name(start), '\n终点', goal, name(goal))

const queue = [[start, []]]
const seen = new Set([start])
let path = null
while (queue.length && !path) {
  const [here, sofar] = queue.shift()
  if (here === goal) { path = sofar; break }
  for (const [dir, target] of exits(here)) {
    if (seen.has(target)) continue
    seen.add(target)
    queue.push([target, [...sofar, `${dir}→${name(target)}`]])
  }
}
console.log(path ? path.join('  ') : '不通')
console.log('步数：' + (path ? path.length : 0))
