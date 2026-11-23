import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:castle_tower_top)', 'been(player, loc:castle_tower_top)')
if (live.at) live.at.player = 'loc:castle_tower_top'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n').join(' / ')
}
choose(menu().find(c => c.id === 'open:item:castle_bell').id)
console.log('钟的菜单：' + menu().map(c => c.label).join(' / '))
const scraped = menu().find(c => c.label === '凑近看被刮掉的那行')
console.log('看：' + (scraped ? choose(scraped.id) : '没有'))
