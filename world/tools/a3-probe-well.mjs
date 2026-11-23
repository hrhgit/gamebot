import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:square_well)', 'been(player, loc:square_well)')
if (live.at) live.at.player = 'loc:square_well'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n').filter(Boolean).join(' / ')
}
choose(menu().find(c => c.id === 'open:item:village_well').id)
console.log('菜单：' + menu().map(c => c.label).join(' / '))
for (let i = 1; i <= 3; i++) {
  const down = menu().find(c => c.label === '往下看')
  console.log(`第 ${i} 次：` + choose(down.id))
}
