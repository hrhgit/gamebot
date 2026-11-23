// 打出从柳渡·岔口走到荒丘·乱葬的那条路，按"地名 + 方向"写成玩家能照着走的一串。
import { readFileSync } from 'node:fs'

const world = JSON.parse(readFileSync('data/world/10_locations.json', 'utf8'))
const dirName = { north: '往北', south: '往南', east: '往东', west: '往西' }
const start = 'loc:village_road_fork'
const goal = 'loc:barrow_graves'

const queue = [[start, []]]
const seen = new Set([start])
let route = null
while (queue.length && !route) {
  const [here, moves] = queue.shift()
  if (here === goal) { route = moves; break }
  for (const [dir, raw] of Object.entries(world.locations[here]?.exits ?? {})) {
    const next = typeof raw === 'string' ? raw : raw?.to
    if (next && !seen.has(next) && world.locations[next]) {
      seen.add(next)
      queue.push([next, [...moves, [dir, world.locations[here].name, world.locations[next].name]]])
    }
  }
}
if (!route) throw new Error('走不到')
console.log(`从「${world.locations[start].name}」出发，${route.length} 步：`)
for (const [dir, from, to] of route) console.log(`  ${from}  ${dirName[dir]}走  →  ${to}`)
