import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))

// 王后门口那道门，本来 n/s/e/w 全被四个方向占满：北是国王寝宫、南是大厅、东是塔梯、西是小教堂。
// 于是"进去吧"之后玩家没有一步能走进她的屋子（要绕塔顶上去）。把西边那一格让给她——
// 小教堂还能从走廊北口或塔顶南口进，不丢。
const door = byId.get('loc:queen_chamber_door')
const chamber = byId.get('loc:queen_chamber')
const chapel = byId.get('loc:castle_chapel')
if (!door || !chamber || !chapel) throw new Error('找不到那几个地方')

door.links = { ...(door.links ?? {}) }
door.links.west = {
  to: 'loc:queen_chamber',
  gate: { fact: 'queen_lets_you_in(player)' },
  blocked: '门关着，推上去有一点软——有人在里面抵着。'
}
chamber.links = { ...(chamber.links ?? {}), east: 'loc:queen_chamber_door' }
if (chapel.links) delete chapel.links.east

writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('门西边 → 王后寝宫（要她让开）；寝宫东边 → 门；小教堂去掉了通往门的那一格')
