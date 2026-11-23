import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const fountain = file.places.find(place => place.id === 'loc:city_fountain')
// "油光不散"这个特征属于沼泽那半条沉船（它漏油）。喷泉的水是浑的，不能也浮油。
fountain.wait = fountain.wait.map(line => line === '喷出来的水落进池里，池面浮着一层油光，不散。' ? '喷出来的水落进池里，池水搅起一层泥，慢慢又沉下去。' : line)
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(fountain.wait.join(' / '))
