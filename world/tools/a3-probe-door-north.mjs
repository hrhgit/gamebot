import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:queen_chamber_door)', 'the_queen_opened_her_door(player)')
if (live.at) live.at.player = 'loc:queen_chamber_door'
const menu = (game.handle({ op: 'choices', state }).choices ?? [])
const north = menu.find(c => c.id === 'move:north')
console.log('往北有吗：' + (north ? north.label : '没有这一项'))
if (north) {
  const out = game.handle({ op: 'choose', state, choice: north.id })
  console.log(String(out.text ?? '').split('\n').join(' / '))
}
