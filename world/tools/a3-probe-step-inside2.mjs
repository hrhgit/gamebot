import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:queen_chamber_door)', 'queen_lets_you_in(player)')
if (live.at) live.at.player = 'loc:queen_chamber_door'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n').filter(Boolean).join(' / ')
}
choose(menu().find(c => c.id === 'open:item:queen_door').id)
console.log(choose(menu().find(c => c.label === '推门进去').id))
console.log('位置：' + (game.get(state).at?.player ?? '?'))
