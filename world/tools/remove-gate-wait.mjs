import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const place of data.places) {
  if (place.id !== 'loc:city_gate_south') continue
  // 那三句改由规则按"第几次等"依次说，避免和 wait 的取模节奏打架
  delete place.wait
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('撤掉 wait 数组，交给三条一次性规则')
