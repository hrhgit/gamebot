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
console.log('房里：' + menu().map(c => c.id + '=' + c.label).join(' / '))
choose(menu().find(c => c.id === 'open:item:south_gate_notices').id)
console.log('告示菜单：' + menu().map(c => c.id + '=' + c.label).join(' / '))
const read = menu().find(c => /读/.test(c.label))
if (read) console.log('读：' + choose(read.id))
const cancel = menu().find(c => c.id === 'cancel')
if (cancel) choose(cancel.id)
const beggar = menu().find(c => c.id === 'open:char:beggar')
console.log('乞丐在菜单里：' + Boolean(beggar))
if (beggar) {
  choose(beggar.id)
  const greet = menu().find(c => c.label === '打招呼')
  console.log('打招呼：' + (greet ? choose(greet.id) : '没有'))
}
