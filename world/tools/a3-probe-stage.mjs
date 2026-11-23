import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,') && !f.startsWith('stage(story:main'))
live.facts.push('at(player, loc:king_chamber)', 'been(player, loc:king_chamber)', 'stage(story:main, stage:castle)')
if (live.at) live.at.player = 'loc:king_chamber'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n').join(' / ')
}
const stage = () => game.get(state).facts.filter(f => f.startsWith('stage(story:main')).join(',')
console.log('开始：' + stage())
const king = menu().find(c => c.id === 'open:char:king')
choose(king.id)
console.log('菜单：' + menu().map(c => c.label).join(' / '))
const pulse = menu().find(c => /脉/.test(c.label))
if (pulse) console.log('脉搏：' + choose(pulse.id))
console.log('之后：' + stage())
