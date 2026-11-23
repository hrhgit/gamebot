import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
// 撤回坐标互换：a2-play 从走廊经小教堂、塔顶进值夜室的那条无门路线会断。
const chamber = byId.get('loc:queen_chamber')
const chapel = byId.get('loc:castle_chapel')
chamber.x = 0
chamber.y = 0
chapel.x = 0
chapel.y = 2
const door = byId.get('loc:queen_chamber_door')
const corridor = byId.get('loc:castle_corridor')
delete door.gates?.west
delete corridor.gates?.north
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('坐标和闸门都恢复原样')
