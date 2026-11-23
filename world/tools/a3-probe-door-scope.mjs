import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const jump = (to, extra = []) => {
  const live = game.get(state)
  live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
  live.facts.push(`at(player, ${to})`, `been(player, ${to})`, ...extra)
  if (live.at) live.at.player = to
}
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n').join(' / ')
}
jump('loc:queen_chamber_door', ['queen_had_you_watched(player)'])
choose(menu().find(c => c.id === 'open:item:queen_door').id)
console.log('门菜单：' + menu().map(c => c.label).join(' / '))
console.log(choose(menu().find(c => c.label === '在门外坐下').id))
const after = game.get(state).facts
console.log('让进=' + after.includes('queen_lets_you_in(player)') + ' 她开门=' + after.includes('the_queen_opened_her_door(player)'))
const door = menu().find(c => c.id === 'open:item:queen_door')
if (door) choose(door.id)
console.log('再开菜单：' + menu().map(c => c.label).join(' / '))
const step = menu().find(c => c.label === '推门进去')
if (step) console.log('推门：' + choose(step.id))
console.log('位置：' + game.get(state).at.player)
const north = menu().find(c => c.id === 'move:north')
if (north) console.log('往北：' + choose(north.id))
