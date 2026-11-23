import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:chapel_altar)', 'been(player, loc:chapel_altar)', 'priest_hesitates(player)')
if (live.at) live.at.player = 'loc:chapel_altar'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n').filter(Boolean).join(' / ')
}
choose(menu().find(c => c.id === 'open:item:chapel_altar').id)
console.log('祭台菜单：' + menu().map(c => c.label).join(' / '))
const sit = menu().find(c => c.label === '在长凳上坐下')
console.log('坐下：' + (sit ? choose(sit.id) : '没有'))
const live2 = game.get(state)
live2.facts = live2.facts.filter(f => !f.startsWith('at(player,'))
live2.facts.push('at(player, loc:riverbank_down)', 'tried_the_whirlpool_cloth(player)')
if (live2.at) live2.at.player = 'loc:riverbank_down'
const m2 = game.handle({ op: 'choices', state }).choices ?? []
console.log('河边菜单：' + m2.map(c => c.label).join(' / '))
const pull = m2.find(c => c.label === '把袖子挑上来')
console.log('挑上来：' + (pull ? choose(pull.id) : '没有'))
console.log('手上：' + (menu().find(c => c.id === 'open:player') ? '有' : '没有'))
