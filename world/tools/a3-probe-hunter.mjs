import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:pinewood_camp)', 'holder(item:roster_page, player)')
if (live.at) live.at.player = 'loc:pinewood_camp'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const open = menu().find(c => c.id === 'open:char:hunter')
if (!open) { console.log('猎人不在：' + menu().map(c => c.label).join(' / ')); process.exit(1) }
const o = game.handle({ op: 'choose', state, choice: open.id })
if (o.state) state = o.state
const look = (game.handle({ op: 'choices', state }).choices ?? []).find(c => c.label === '打量')
const o2 = game.handle({ op: 'choose', state, choice: look.id })
console.log(String(o2.text ?? '').split('\n').join(' / '))
