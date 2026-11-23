import { readFileSync } from 'node:fs'
const data = JSON.parse(readFileSync('content/places.json', 'utf8'))
const place = data.places.find(p => p.id === 'loc:castle_tower_stairs')
console.log(Object.keys(place))
console.log(JSON.stringify(place).slice(0, 600))
