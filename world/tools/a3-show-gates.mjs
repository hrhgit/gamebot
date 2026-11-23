import { readFileSync } from 'node:fs'
const data = JSON.parse(readFileSync('content/places.json', 'utf8'))
for (const place of data.places) {
  if (!['loc:castle_kitchen_door', 'loc:castle_tower_stairs', 'loc:cave_hall'].includes(place.id)) continue
  console.log(place.id, place.name)
  for (const [direction, exit] of Object.entries(place.exits ?? {})) {
    if (typeof exit === 'string') { console.log(`   ${direction} -> ${exit}`); continue }
    console.log(`   ${direction} -> ${exit.to}`)
    console.log(`      gate: ${JSON.stringify(exit.gate)}`)
    console.log(`      blocked: ${(exit.blocked ?? '').slice(0, 90)}`)
  }
}
