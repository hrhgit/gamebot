import { readFileSync } from 'node:fs'
const world = JSON.parse(readFileSync('data/world/10_locations.json', 'utf8'))
const locs = world.locations ?? world
for (const [id, place] of Object.entries(locs)) {
  for (const [dir, target] of Object.entries(place.exits ?? {})) {
    if (typeof target !== 'string') {
      console.log(`${place.name} ${dir} →`, JSON.stringify(target))
    }
  }
}
