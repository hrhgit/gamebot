import { readFileSync } from 'node:fs'
const data = JSON.parse(readFileSync('content/places.json', 'utf8'))
const items = JSON.parse(readFileSync('content/items.json', 'utf8')).items
const people = JSON.parse(readFileSync('content/people.json', 'utf8')).characters
const itemsAt = new Set(items.map(i => i.at ?? i.holder).filter(Boolean))
const peopleAt = new Set(people.map(p => p.at))
for (const place of data.places) {
  if (itemsAt.has(place.id) || peopleAt.has(place.id) || (place.wait ?? []).length) continue
  console.log(`${place.id} | ${place.name} | ${place.area}`)
}
