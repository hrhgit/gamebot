import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const live = game.get(state)
live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
live.facts.push('at(player, loc:village_road_north)', 'been(player, loc:village_road_north)')
if (live.at) live.at.player = 'loc:village_road_north'
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n').filter(Boolean).join(' / ')
}
const notice = menu().find(c => c.id === 'open:item:village_notice')
if (!notice) { console.log('那儿没有告示：' + menu().map(c => c.label).join('/')); process.exit(0) }
choose(notice.id)
const text = choose(menu().find(c => /读/.test(c.label)).id)
console.log(text)
console.log('出现"我停了三天"次数：' + (text.match(/我停了三天/g) ?? []).length)
