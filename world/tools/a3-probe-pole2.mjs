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
jump('loc:cooper')
const live = game.get(state)
live.facts.push('hoisted_the_flag(player)', 'knows(player, secret:flag_the_man)')
const open = menu().find(c => c.id === 'open:char:cooper')
console.log('打开恩德：' + choose(open.id).slice(0, 40))
const look = menu().find(c => c.label === '打量')
console.log('打量：' + choose(look.id))
const cancel = menu().find(c => c.id === 'cancel')
if (cancel) choose(cancel.id)
const again = menu().find(c => c.id === 'open:char:cooper')
choose(again.id)
console.log('菜单：' + menu().map(c => c.label).join(' / '))
const keep = menu().find(c => c.label === '让他拔了吧')
console.log('让他别拔：' + choose(keep.id))
console.log('事实：' + game.get(state).facts.filter(f => f.includes('the_pole')).join(','))

