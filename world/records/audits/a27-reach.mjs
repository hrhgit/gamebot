
import { createApi } from '../../api.mjs'
const api = createApi()
const start = api.respond({ op: 'new', seed: 3 })
const map = api.respond({ op: 'map' })
const placeIds = new Set(map.places.map(p => p.id))
const seen = new Map()
const locOf = (changes) => {
  for (const c of changes || []) {
    const m = /^place:player = "(loc:[a-z_]+)"/.exec(c)
    if (m) return m[1]
  }
  return null
}
let r0 = api.respond({ op: 'choices', state: start.state })
seen.set('loc:liudu_gate', start.state)
const queue = [[start.state, 'loc:liudu_gate']]
let expanded = 0
while (queue.length && expanded < 4000) {
  const [state, from] = queue.shift()
  expanded++
  const r = api.respond({ op: 'choices', state })
  for (const c of (r.choices || [])) {
    if (c.kind !== 'go') continue
    if (!c.id.startsWith('go:loc:')) continue
    const target = c.id.slice(3)
    if (!placeIds.has(target) || seen.has(target)) continue
    const rr = api.respond({ op: 'choose', state, choice: c.id })
    if (rr.error || !rr.state) continue
    seen.set(target, rr.state)
    queue.push([rr.state, target])
  }
}
console.log('expanded', expanded, 'places reached', seen.size, '/', map.places.length)
const missing = map.places.filter(p => !seen.has(p.id)).map(p => p.id + '|' + p.name + '|' + p.area)
console.log('UNREACHED (' + missing.length + '):')
console.log(missing.join('\n'))
