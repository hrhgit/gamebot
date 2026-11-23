import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:village_road_fork)', 'read(player, item:village_notice)')
if (live.at) live.at.player = 'loc:village_road_fork'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '')
}
choose(menu().find(c => c.id === 'open:char:child_ti').id)
choose(menu().find(c => c.label === '说话').id)
console.log('打招呼 → ' + choose(menu().find(c => c.label === '打招呼').id))
console.log('事实：' + game.get(state).facts.filter(f => f.includes('village_notice')).join(','))
