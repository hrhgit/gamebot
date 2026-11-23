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
jump('loc:chapel_altar', ['priest_hesitates(player)'])
console.log('祭台房间：' + menu().map(c => c.id + '=' + c.label).join(' / '))
jump('loc:riverbank_down', ['tried_the_whirlpool_cloth(player)'])
console.log('河滩房间：' + menu().map(c => c.id + '=' + c.label).join(' / '))
