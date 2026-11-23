import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const place = file.places.find(item => item.id === 'loc:square')
place.desc.after = '广场上散着一层没扫的谷壳，靠东头那段被踩出一条空处。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(place.desc.after)
