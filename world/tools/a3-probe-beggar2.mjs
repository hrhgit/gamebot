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
choose(menu().find(c => /读/.test(c.label)).id)
choose(menu().find(c => c.id === 'cancel').id)
choose(menu().find(c => c.id === 'open:char:beggar').id)
console.log('人菜单：' + menu().map(c => c.label).join(' / '))
choose(menu().find(c => c.label === '说话').id)
console.log('说话菜单：' + menu().map(c => c.label).join(' / '))
console.log('打招呼：' + choose(menu().find(c => c.label === '打招呼').id))
