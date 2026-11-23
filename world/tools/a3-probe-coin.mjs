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
jump('loc:city_fountain')
const take = menu().find(c => c.label === '伸手捞一枚')
if (!take) { console.log('没有这个动作：' + menu().map(c => c.label).join(' / ')); process.exit(1) }
const out = game.handle({ op: 'choose', state, choice: take.id })
if (out.state) state = out.state
console.log(String(out.text ?? '').split('\n').join(' / '))
console.log('铜板：' + game.get(state).facts.filter(f => f.startsWith('holder(item:coin')).join(','))
const open = menu().find(c => c.id === 'open:char:city_child')
if (open) {
  const o = game.handle({ op: 'choose', state, choice: open.id })
  if (o.state) state = o.state
  const look = menu().find(c => c.label === '打量')
  const o2 = game.handle({ op: 'choose', state, choice: look.id })
  console.log('提姆：' + String(o2.text ?? '').split('\n').join(' / '))
}
