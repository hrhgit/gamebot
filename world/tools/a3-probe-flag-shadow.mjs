import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:village_road_fork)', 'hoisted_the_flag(player)')
if (live.at) live.at.player = 'loc:village_road_fork'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const wait = menu().find(c => c.id === 'wait')
const out = game.handle({ op: 'choose', state, choice: wait.id })
if (out.state) state = out.state
console.log(String(out.text ?? '').split('\n').join(' / '))
console.log('锁：' + (game.get(state).facts.includes('saw_the_flag_shadow(player)')))
