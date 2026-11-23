import { readFileSync } from 'node:fs'
const data = JSON.parse(readFileSync('content/places.json', 'utf8'))
const items = JSON.parse(readFileSync('content/items.json', 'utf8')).items
const people = JSON.parse(readFileSync('content/people.json', 'utf8')).characters
const itemsAt = new Set(items.map(i => i.at ?? i.holder).filter(Boolean))
const peopleAt = new Set(people.map(p => p.at))
const byArea = new Map()
for (const place of data.places) {
  if (itemsAt.has(place.id) || peopleAt.has(place.id) || (place.wait ?? []).length) continue
  byArea.set(place.area, (byArea.get(place.area) ?? 0) + 1)
}
console.log([...byArea.entries()].map(([area, n]) => `${area}: ${n}`).join('  '))
console.log('--- village 的空白格 ---')
for (const place of data.places) {
  if (place.area !== 'village') continue
  if (itemsAt.has(place.id) || peopleAt.has(place.id) || (place.wait ?? []).length) continue
  console.log(`  ${place.name} | ${place.id}`)
}
