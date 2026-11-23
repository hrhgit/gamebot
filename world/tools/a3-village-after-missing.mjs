import { readFileSync } from 'node:fs'
const data = JSON.parse(readFileSync('content/places.json', 'utf8'))
const lacks = data.places.filter(p => p.area === 'village' && (typeof p.desc === 'string' || !p.desc.after))
console.log(lacks.length)
for (const p of lacks) console.log(`${p.id} | ${p.name}`)
