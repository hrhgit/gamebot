import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:chapel_altar)', 'been(player, loc:chapel_altar)')
if (live.at) live.at.player = 'loc:chapel_altar'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n').filter(Boolean).join(' / ')
}
console.log('祭坛有：' + menu().filter(c => c.id.startsWith('open:item')).map(c => c.label).join(' / '))
const letter = menu().find(c => c.id === 'open:item:burnt_letter')
if (letter) {
  choose(letter.id)
  console.log('读：' + choose(menu().find(c => /读/.test(c.label)).id).slice(0, 200))
} else { console.log('没有那封信') }
