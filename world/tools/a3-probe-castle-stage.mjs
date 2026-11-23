import { createGame } from '../engine/game.mjs'
const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
const jump = (to) => {
  const live = game.get(state)
  live.facts = live.facts.filter(f => !f.startsWith('at(player,'))
  live.facts.push(`at(player, ${to})`, `been(player, ${to})`)
  if (live.at) live.at.player = to
}
const menu = () => (game.handle({ op: 'choices', state }).choices ?? [])
const choose = (id) => {
  const out = game.handle({ op: 'choose', state, choice: id })
  if (out.state) state = out.state
  return String(out.text ?? '').split('\n').join(' / ')
}
// 南门告示
jump('loc:city_gate_south')
console.log('地上有：' + menu().filter(c => c.id.startsWith('open:item:')).map(c => c.label).join(' / '))
const notice = menu().find(c => c.id === 'open:item:south_gate_notices')
if (notice) {
  choose(notice.id)
  const read = menu().find(c => c.label === '读一读' || c.label === '读')
  console.log('读：' + (read ? choose(read.id) : '（没有读的选项：' + menu().map(c => c.label).join('/') + '）'))
}
// 主线 castle → 试脉搏
const stageOf = () => game.get(state).numbers['stage_index(story:main)']
jump('loc:king_chamber')
const live = game.get(state)
live.numbers['stage_index(story:main)'] = 2
console.log('进城堡之前 stage_index=' + stageOf())
const king = menu().find(c => c.id === 'open:char:king')
if (king) {
  choose(king.id)
  const pulse = menu().find(c => c.label === '试一试探他的脉搏' || c.label.includes('脉搏'))
  if (pulse) choose(pulse.id)
}
console.log('试脉搏之后 stage_index=' + stageOf())
