import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:village_road_fork)', 'the_pole_comes_down(player)')
if (live.at) live.at.player = 'loc:village_road_fork'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const out = game.handle({ op: 'choose', state, choice: menu().find(c => c.id === 'wait').id })
if (out.state) state = out.state
console.log(String(out.text ?? '').split('\n').join(' / '))
