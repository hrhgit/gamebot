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
jump('loc:city_fountain')
console.log('捞之前铜币：' + (game.get(state).numbers['held(item:coin, player)'] ?? '?'))
const take = menu().find(c => c.label === '伸手捞一枚')
console.log(choose(take.id))
console.log('捞之后铜币：' + (game.get(state).numbers['held(item:coin, player)'] ?? '?'))

jump('loc:swamp_wreck')
console.log('沉船等待：' + choose(menu().find(c => c.id === 'wait').id))

jump('loc:queen_chamber_door', ['queen_had_you_watched(player)'])
const door = menu().find(c => c.id === 'open:item:queen_door')
if (door) {
  choose(door.id)
  console.log('门菜单：' + menu().map(c => c.label).join(' / '))
  const sit = menu().find(c => c.label === '在门外坐下')
  console.log('坐下：' + choose(sit.id))
  console.log('让进：' + game.get(state).facts.includes('queen_lets_you_in(player)'))
}
