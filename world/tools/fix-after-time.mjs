import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const after = {
  'loc:barrow_graves': '土堆还是那些。有一处新翻的土，很小，上面压着一块石——不像是坟。',
  'loc:city_gate_south': '告示最上面那张的墨还没干，纸角被风掀起一点。守门的人换了个站处，枪靠在肩上。',
  'loc:forge': '炉子里的火比刚才旺。墙上挂的东西挪了位置，几处钉子空着。',
}
let n = 0
for (const place of data.places) {
  const text = after[place.id]
  if (!text || typeof place.desc === 'string' || !place.desc.after) continue
  place.desc.after = text
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`改了 ${n} 处 after`)
