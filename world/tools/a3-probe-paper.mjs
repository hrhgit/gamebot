import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:chapel_altar)', 'holder(item:village_notice, player)')
if (live.at) live.at.player = 'loc:chapel_altar'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const open = menu().find(c => c.id === 'open:char:old_priest')
if (!open) { console.log('布兰不在'); process.exit(1) }
const o = game.handle({ op: 'choose', state, choice: open.id })
if (o.state) state = o.state
const look = menu().find(c => c.label === '打量')
const o2 = game.handle({ op: 'choose', state, choice: look.id })
console.log(String(o2.text ?? '').split('\n').join(' / '))
