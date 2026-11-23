import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
const door = byId.get('loc:queen_chamber_door')
const chamber = byId.get('loc:queen_chamber')
const chapel = byId.get('loc:castle_chapel')
const corridor = byId.get('loc:castle_corridor')
if (!door || !chamber || !chapel || !corridor) throw new Error('找不到那几个地方')

// 出口是 build 按 (x,y) 邻接算出来的，所以我那两条 links 是重复的——撤掉，改坐标。
delete door.links?.west
delete chamber.links?.east
if (door.links && !Object.keys(door.links).length) delete door.links

// 互换两格的坐标：王后寝宫搬到门西边 (0,2)，小教堂搬到 (0,0)。
chamber.x = 0
chamber.y = 2
chapel.x = 0
chapel.y = 0

// 门西边（她的屋子）要她让开才进得去。
door.gates = { ...(door.gates ?? {}) }
door.gates.west = {
  gate: { fact: 'queen_lets_you_in(player)' },
  blocked: '门关着，推上去有一点软——有人在里面抵着。'
}
// 走廊北口现在通到她的屋子，同样要她让开。
corridor.gates = { ...(corridor.gates ?? {}) }
corridor.gates.north = {
  gate: { fact: 'queen_lets_you_in(player)' },
  blocked: '门关着。门缝里没有光。'
}

writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('王后寝宫 (0,2)、小教堂 (0,0)；门西、走廊北两处都要 queen_lets_you_in')
