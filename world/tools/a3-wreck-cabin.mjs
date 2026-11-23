// 沉船那一格的两个"想看看舱里有什么"：玩家两次试玩都问到"能不能进船舱、水声从哪来"。
// 只加一个看进去的动作，不设事实、不碰灯那几条规则。
import { readFileSync, writeFileSync } from 'node:fs'

const placesPath = 'content/places.json'
const places = JSON.parse(readFileSync(placesPath, 'utf8'))
const wreck = places.places.find(place => place.id === 'loc:swamp_wreck')
if (!wreck) throw new Error('找不到沉船')
wreck.traits = Array.from(new Set([...(wreck.traits ?? []), 'wreck_hull']))
// 路上那道新车辙：他走的方向，路上看得见。
const road = places.places.find(place => place.id === 'loc:road_1')
if (!road) throw new Error('找不到官道·南段')
const line = '路边的草被车轮压过，压出一道新的印子，一直往北去。'
if (!Array.isArray(road.wait)) road.wait = []
if (!road.wait.includes(line)) road.wait.push(line)
writeFileSync(placesPath, JSON.stringify(places, null, 2) + '\n', 'utf8')

const behavior = {
  about: '沉船：半条船陷在泥里，舱口朝上。能看进去，不能下去。',
  traits: {
    wreck_hull: {
      meaning: '半条陷在泥里的船：舱口开着，舱里是水',
      menu: [
        { label: '探身进舱口', does: 'lean_into_the_wreck' },
        { label: '打量', does: 'look' }
      ]
    }
  },
  actions: {
    lean_into_the_wreck: {
      meaning: '把上半身探进舱口看一眼（进不去，胳膊不够长）',
      needs: [],
      changes: [],
      text: '（你一只手撑在舱口边上，另一只手探进去。）舱里是半舱水，水面上浮着一层油花，一起一伏——不是风，是船身在动。水声不是水在流，是水在船板底下晃，撞着隔板，一下，一下，很慢。（你想再往里，胳膊不够长。舱底那截梯子泡在水里，踩上去不知道会怎么样。）'
    }
  }
}
writeFileSync('behaviors/story_wreck.json', JSON.stringify(behavior, null, 2) + '\n', 'utf8')
console.log('沉船加了 traits：' + wreck.traits.join(','))
