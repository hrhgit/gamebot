import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const renames = {
  'loc:south_lane_upper': '南街·哭声',
  'loc:south_lane_w1': '南街·钉死的门',
  'loc:south_lane_w2': '南街·药味',
  'loc:south_lane_mid': '南街·烧纸',
  'loc:south_lane_e1': '南街·炭圈',
  'loc:road_2': '官道·风口',
  'loc:road_north': '官道·望桥',
}
let text = readFileSync(file, 'utf8')
let done = 0
for (const [id, name] of Object.entries(renames)) {
  const at = text.indexOf(`"id": "${id}",`)
  if (at < 0) { console.log(`✗ ${id}`); continue }
  const nameAt = text.indexOf('"name":', at)
  const end = text.indexOf('\n', nameAt)
  text = text.slice(0, nameAt) + `"name": "${name}",` + text.slice(end)
  done++
}
JSON.parse(text)
writeFileSync(file, text, 'utf8')
console.log(`改了 ${done} 处`)
