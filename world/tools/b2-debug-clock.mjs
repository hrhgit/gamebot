import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, hasFact, number } from '../engine/model.mjs'
const game = await createGame()
let state = game.newGame(23)
const menu = () => game.handle({ op: 'choices', state }).choices ?? []
const click = id => { state = game.handle({ op: 'choose', state, choice: id }).state }
const has = f => hasFact(game.get(state), f)
const send = p => { const s = game.get(state); setValueFact(s, 'at', PLAYER, p); state = game.add(s) }
send('loc:castle_outer')
const s0 = game.get(state)
s0.facts.push('been(player, loc:pinewood_hollow)', 'captain_told_about_the_roster(player)', 'castle_gate_passed(player)')
state = game.add(s0)
click(menu().find(o => String(o.id) === 'open:char:captain').id)
console.log('洛德菜单：' + menu().map(o => o.label).join(' / '))
const tell = menu().find(o => o.label === '说林子里住着一个人')
if (!tell) { console.log('✗ 没有告发项'); process.exit(0) }
click(tell.id)
console.log('说完：captain_asked=' + has('captain_asked_the_question(player)') + ' someone=' + has('someone_is_looking(player)'))
while (menu().some(o => o.id === 'cancel')) click('cancel')
for (let i = 0; i < 10; i++) {
  const w = menu().find(o => String(o.id) === 'wait')
  if (w) click(w.id)
  console.log(`  第 ${i + 1} 拍：watch=${number(game.get(state), 'wal_watch(player)')} at=${game.get(state).facts.find(f => f.startsWith('at(char:deserter, '))}`)
  if (has('wal_settled(player)')) { console.log('  人被带回来了'); break }
}
