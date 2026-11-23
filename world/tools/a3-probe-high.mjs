import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const jump = (to) => {
  const live = game.get(state)
  live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
  live.facts.push(`at(player, ${to})`, `been(player, ${to})`)
  if (live.at) live.at.player = to
}
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
jump('loc:city_fountain')
console.log('喷泉：' + menu().map(c => c.label).join(' / '))
const coin = menu().find(c => c.label === '看池底的铜板')
if (coin) {
  const out = game.handle({ op: 'choose', state, choice: coin.id })
  if (out.state) state = out.state
  console.log(String(out.text ?? '').split('\n').join(' / '))
}
jump('loc:city_wall_west')
console.log('城墙：' + menu().map(c => c.label).join(' / '))
const wall = menu().find(c => c.label === '贴着墙垛往外看')
if (wall) {
  const out = game.handle({ op: 'choose', state, choice: wall.id })
  if (out.state) state = out.state
  console.log(String(out.text ?? '').split('\n').join(' / '))
}
