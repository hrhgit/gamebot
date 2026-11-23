// 把 b6 写的「没人时的回应」三句挂到三个"人不在、但空间还在动"的地方。
// 判据（b6 的原话）：不要写「没有人回答你」——那是把玩家的动作判成无效。
import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const add = {
  'loc:inn': '（话问出口，你才想起人不在这儿。火塘里爆了一声，很小，像有人往里头扔了颗果核。）',
  'loc:cathedral': '（你的问题落在空处。过了一会儿，屋檐上掉下一滴水，正好落在你脚边。）',
  'loc:square_well': '（没有人应。远处有人在敲什么东西——三下，停很久，再敲三下。）',
}
let n = 0
for (const place of data.places) {
  const line = add[place.id]
  if (!line) continue
  place.wait = [...(place.wait ?? []), line]
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`挂了 ${n} 处`)
