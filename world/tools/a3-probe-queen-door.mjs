import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:queen_chamber_door)', 'been(player, loc:queen_chamber_door)')
if (live.at) live.at.player = 'loc:queen_chamber_door'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const show = label => console.log(label + '：' + menu().map(c => c.id + '(' + c.label + ')').join(' / '))
show('刚站到门前')
game.get(state).facts.push('queen_lets_you_in(player)')
const wait = game.handle({ op: 'choose', state, choice: 'wait' })
if (wait.state) state = wait.state
show('她说进去吧之后')
const north = menu().find(c => c.id === 'move:north')
if (north) {
  const out = game.handle({ op: 'choose', state, choice: north.id })
  if (out.state) state = out.state
  console.log('往北：' + String(out.text ?? '').split('\n').join(' / '))
}
