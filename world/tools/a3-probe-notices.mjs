import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:city_gate_south)', 'been(player, loc:city_gate_south)')
if (live.at) live.at.player = 'loc:city_gate_south'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n').join(' / ')
}
choose(menu().find(c => c.id === 'open:item:south_gate_notices').id)
console.log('菜单：' + menu().map(c => c.label).join(' / '))
const read = menu().find(c => /读/.test(c.label))
console.log('读：' + (read ? choose(read.id) : '没有'))
