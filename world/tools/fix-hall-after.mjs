import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
let changed = null
for (const place of data.places) {
  if (place.id !== 'loc:castle_hall') continue
  if (typeof place.desc === 'object' && place.desc.after) {
    changed = place.desc.after
    place.desc.after = '角落那盏灯下多了一个杯子，杯底还有一点酒，没喝完。'
  }
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('旧: ' + (changed ?? '(没有 after 这层)'))
