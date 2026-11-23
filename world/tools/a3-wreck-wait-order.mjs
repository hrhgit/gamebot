import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const wreck = file.places.find(place => place.id === 'loc:swamp_wreck')
const oil = '船身外侧的水面上有一道油花，细的，从船底下往外走。'
const rest = wreck.wait.filter(line => line !== oil)
wreck.wait = [oil, ...rest]
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(wreck.wait.join(' / '))
