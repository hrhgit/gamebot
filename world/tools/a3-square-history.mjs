import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const square = file.places.find(place => place.id === 'loc:square_center')
square.desc.history = '这块石板原来是晒麦子的。后来村里有事要众人点头，就站在上面说；说完了，不同意的走开，剩下的就算过了。所以这村里的事从来没投过票——是从石头上走开的人说了算。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(square.desc.history)
