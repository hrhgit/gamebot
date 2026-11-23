import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const add = {
  'loc:road_west_pit': '风从西边过来，里头夹着一个人的声音，在数数——数到七停一下，又从一数起。',
  'loc:barrow_steps': '石阶上头有人在数数。数到七就停，停很久，再从头数。',
}
let n = 0
for (const place of data.places) {
  const line = add[place.id]
  if (!line) continue
  place.wait = [...(place.wait ?? []), line]
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`加了 ${n} 处`)
