// **不再把玩家拉回主线。**
//
// 旧的四条都挂在 `idle(story:main)` 上——玩家离开主线越久，世界越使劲把他拽回来：
//   15 拍：同处一地的人开口指路；
//   30 拍：王城来的人出现在村口，然后一路朝玩家走。
//
// 新 DIRECTION：主线自己在发生，不等玩家。所以：
//   · 删掉“有人指路”和“朝玩家走”这两条；
//   · 王城来的人改成**按世界钟自己到**——到了就待在那儿，谁路过谁听见他说什么；
//   · 他到得早还是晚，跟玩家在不在主线毫无关系。
//
//   node tools/unhook-pull.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const DROP = [
  'person_speaks_up_when_the_player_drifts',
  'courier_walks_toward_the_player_when_the_world_drifts',
]
const before = doc.rules.length
doc.rules = doc.rules.filter(rule => !DROP.includes(rule.id))

const ARRIVE_BY = 12 // 世界钟走到第 12 拍，他上路到了——**和玩家在哪儿、碰没碰主线无关**

const comes = doc.rules.find(rule => rule.id === 'courier_comes_when_the_player_drifts')
if (comes) {
  comes.id = 'courier_comes_on_his_own'
  comes.meaning = `世界钟走到第 ${ARRIVE_BY} 拍，王城来的人自己到了村口——不等玩家，也不跟着玩家`
  comes.when = { tick: true }
  comes.if = [
    { compare: 'step', of: 'world', op: '>=', to: ARRIVE_BY },
    { fact: 'not arrived(char:king_courier)' },
  ]
  comes.then = [
    { do: '$self: move(to=loc:village_road_fork)' },
    { now: 'arrived(char:king_courier)' },
  ]
}

const tells = doc.rules.find(rule => rule.id === 'courier_has_arrived_and_says_his_one_line')
if (tells) {
  tells.id = 'courier_says_his_line_to_whoever_is_there'
  tells.meaning = '他到了以后，谁跟他同处一地谁就听见他那句话——**不用玩家去问，也不用玩家在主线里**'
  tells.if = [
    { fact: 'arrived(char:king_courier)' },
    { fact: 'at(player, $where)' },
    { fact: 'at($self, $where)' },
    { fact: 'not heard_courier($self)' },
  ]
  tells.then = [
    { say: '{tell: knows($self, secret:castle_sealed)}', to: 'player' },
    { now: 'heard_courier($self)' },
  ]
}

writeJsonAtomic(path, doc)
console.log(`删掉 ${before - doc.rules.length + 0} 条拉人的规则；王城来的人改成第 ${ARRIVE_BY} 拍自己到；共 ${doc.rules.length} 条。`)
