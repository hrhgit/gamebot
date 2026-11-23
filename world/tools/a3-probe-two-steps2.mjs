import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const jump = (to, extra = []) => {
  const live = game.get(state)
  live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
  live.facts.push(`at(player, ${to})`, ...extra)
  if (live.at) live.at.player = to
}
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n').filter(Boolean).join(' / ')
}
jump('loc:riverbank_down', ['tried_the_whirlpool_cloth(player)'])
console.log('河滩房间：' + menu().map(c => c.label).join(' / '))
console.log('挑：' + choose(menu().find(c => c.id === 'place:1').id))
const held = game.get(state).facts.filter(f => f.startsWith('holder(item:torn_sleeve'))
console.log('手上：' + (held.join(',') || '没有'))
jump('loc:chapel_altar', ['priest_hesitates(player)'])
console.log('坐下：' + choose(menu().find(c => c.id === 'place:1').id))
