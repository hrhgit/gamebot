import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const night = '门上的铜在夜里发暗。门缝底下漏出一条很细的光，只够照见脚边一块石板——那块石板是干的，别处都返潮。有人在这儿站了很久。'
let done = 0
for (const place of data.places) {
  if (place.id !== 'loc:queen_chamber_door') continue
  if (typeof place.desc === 'string') place.desc = { first: place.desc, night }
  else place.desc = { ...place.desc, night }
  done++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`补了 ${done} 处`)
