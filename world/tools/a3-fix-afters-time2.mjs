import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
const fixes = {
  'loc:city_wall_west': '棚子底下晒的药草，底下压着一层旧的，颜色发黑。晒药的绳子松了一道。',
  'loc:king_chamber': '他还睡着。被子还是那个折角，手还是那个姿势。屋里那股水的味道比别处重，像有谁在这屋子里放过一盆水。',
  'loc:castle_tower_top': '风还是从四面来。田里的绿色很深——雨一直在下，只是没有人抬头看。'
}
for (const [id, text] of Object.entries(fixes)) {
  const place = byId.get(id)
  if (!place) throw new Error('找不到 ' + id)
  if (typeof place.desc === 'string') place.desc = { first: place.desc }
  place.desc.after = text
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('改了 ' + Object.keys(fixes).length + ' 处')
