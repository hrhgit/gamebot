import { readFileSync } from 'node:fs'
const world = JSON.parse(readFileSync('data/world/10_locations.json', 'utf8'))
const locs = world.locations ?? world
const byId = new Map(Object.entries(locs))
const name = id => byId.get(id)?.name ?? id
for (const id of byId.keys()) {
  const n = name(id)
  if (!/黑松林|官道|路边|桥头|石桥|银冠城·南门|大教堂|广场·喷泉|市集·西头|城墙·西段|银冠堡·外庭/.test(n)) continue
  const ex = Object.entries(byId.get(id).exits ?? {}).map(([d, t]) => `${d}→${name(String(t))}`)
  console.log(`${n}: ${ex.join(' · ')}`)
}
