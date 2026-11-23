import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, hasFact, number } from '../engine/model.mjs'
const game = await createGame()
let state = game.newGame(7)
const menu = () => game.handle({ op: 'choices', state }).choices ?? []
const click = id => { state = game.handle({ op: 'choose', state, choice: id }).state }
const has = f => hasFact(game.get(state), f)
const send = p => { const s = game.get(state); setValueFact(s, 'at', PLAYER, p); state = game.add(s) }
const esc = () => { while (menu().some(o => o.id === 'cancel')) click('cancel') }
send('loc:castle_outer')
const s0 = game.get(state); s0.facts.push('castle_gate_passed(player)'); state = game.add(s0)
// hear_the_roster: 洛德问名册
click(menu().find(o => String(o.id) === 'open:char:captain').id)
click(menu().find(o => String(o.id) === 'm:3').id)
esc()
console.log('captain_told=' + has('captain_told_about_the_roster(player)'))
// earn trust
send('loc:pinewood_hollow')
click(menu().find(o => String(o.id) === 'open:char:deserter').id)
for (let i = 0; i < 8 && !has('wals_trusts(player)'); i++) {
  const labels = menu().map(o => o.label)
  const feed = labels.includes('把吃的放在他脚边，不看他') ? menu().find(o => o.label === '把吃的放在他脚边，不看他') : null
  const sit = labels.includes('在离他三步的地方坐下来') ? menu().find(o => o.label === '在离他三步的地方坐下来') : null
  if (feed) click(feed.id); else if (sit) click(sit.id); else break
  esc(); click(menu().find(o => String(o.id) === 'open:char:deserter').id)
}
esc()
console.log('trusts=' + has('wals_trusts(player)') + ' warned=' + has('warned_the_deserter(player)') + ' asked=' + has('captain_asked_the_question(player)'))
send('loc:castle_outer')
click(menu().find(o => String(o.id) === 'open:char:captain').id)
console.log('洛德菜单：' + menu().map(o => o.label).join(' / '))
