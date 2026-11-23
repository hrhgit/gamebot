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
  return String(out.text ?? '').split('\n').filter(Boolean).join(' / ')
}
choose(menu().find(c => c.id === 'open:item:south_gate_notices').id)
console.log('读1：' + choose(menu().find(c => /读/.test(c.label)).id))
choose(menu().find(c => c.id === 'cancel').id)
console.log('等一拍：' + choose(menu().find(c => c.id === 'wait').id))
choose(menu().find(c => c.id === 'open:item:south_gate_notices').id)
console.log('读2：' + choose(menu().find(c => /读/.test(c.label)).id))
