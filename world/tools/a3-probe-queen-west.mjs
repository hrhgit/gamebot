import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:queen_chamber_door)', 'been(player, loc:queen_chamber_door)')
if (live.at) live.at.player = 'loc:queen_chamber_door'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const go = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n')[0]
}
console.log('没让开时往西：' + go('move:west'))
game.get(state).facts.push('queen_lets_you_in(player)')
const wait = game.handle({ op: 'choose', state, choice: 'wait' })
if (wait.state) state = wait.state
console.log('让开之后往西：' + go('move:west'))
console.log('从屋里往东：' + go('move:west') + ' / ' + menu().map(c => c.id).join(','))
