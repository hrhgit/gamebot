import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
const trail = byId.get('loc:pinewood_trail')
trail.desc.first = '草压在两边，中间让出一条窄路，只够一个东西走。路边有吃剩的骨头。'
const edge = byId.get('loc:swamp_edge')
edge.desc.after = '水草被压出一条道，断掉的草叶还是新的：有人从这里进去过。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('done')
