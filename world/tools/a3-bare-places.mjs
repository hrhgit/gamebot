import { readFileSync } from 'node:fs'
const data = JSON.parse(readFileSync('content/places.json', 'utf8'))
const items = JSON.parse(readFileSync('content/items.json', 'utf8')).items
const people = JSON.parse(readFileSync('content/people.json', 'utf8')).characters
const itemsAt = new Map()
for (const item of items) {
  const where = item.at ?? item.holder
  if (!where) continue
  if (!itemsAt.has(where)) itemsAt.set(where, 0)
  itemsAt.set(where, itemsAt.get(where) + 1)
}
const peopleAt = new Map()
for (const person of people) peopleAt.set(person.at, (peopleAt.get(person.at) ?? 0) + 1)
let bare = 0, thin = 0
const list = []
for (const place of data.places) {
  const it = itemsAt.get(place.id) ?? 0
  const pp = peopleAt.get(place.id) ?? 0
  const w = (place.wait ?? []).length
  const hasNight = typeof place.desc === 'object' && place.desc.night
  if (!it && !pp && !w) { bare++; list.push(`  ${place.name} (${place.id})`) }
  else if (!it && !pp && w <= 1) thin++
}
console.log(`没人、没东西、没等待句的格子：${bare} 个`)
console.log(`只有 1 句等待句、也没有人和东西的：${thin} 个`)
console.log(list.slice(0, 18).join('\n'))
