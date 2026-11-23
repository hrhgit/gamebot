import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const add = {
  'loc:road_north': ['桥那边今天有人走过：草从桥的那一头往这一头倒。', '路边的草压下去又立起来，压的方向不止一个人。'],
  'loc:bridge_north': ['桥栏上系过一条布，颜色洗白了，系的是死结。', '桥板缝里卡着一点新的草屑——有人从草里走过来，才带得上来。'],
}
let n = 0
for (const place of data.places) {
  const lines = add[place.id]
  if (!lines) continue
  place.wait = [...(place.wait ?? []), ...lines]
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`加了 ${n} 处`)
