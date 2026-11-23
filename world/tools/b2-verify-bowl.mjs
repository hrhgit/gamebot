import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'
const game = await createGame()
let state = game.newGame(61)
const menu = () => game.handle({ op: 'choices', state }).choices ?? []
const click = id => { state = game.handle({ op: 'choose', state, choice: id }).state }
const send = p => { const s = game.get(state); setValueFact(s, 'at', PLAYER, p); state = game.add(s) }

send('loc:pinewood_hollow')
const s0 = game.get(state); s0.facts.push('wal_went_back(player)'); state = game.add(s0)
const bowl = menu().find(o => o.label === '掀开石头，把那只碗拿出来')
console.log('洼地里有没有「掀开石头，把那只碗拿出来」：' + Boolean(bowl))
if (bowl) {
  click(bowl.id)
  console.log('按下去之后记下了 covered_the_bowl：' + game.get(state).facts.includes('covered_the_bowl(player)'))
}

// 外庭：他已经站在院子里，打量他，应该是院子里的样子（不削木棍）
const s1 = game.get(state)
setValueFact(s1, 'at', PLAYER, 'loc:castle_outer')
s1.facts.push('wal_settled(player)', 'at(char:deserter, loc:castle_outer)')
state = game.add(s1)
const deserter = menu().find(o => String(o.id) === 'open:char:deserter')
click(deserter.id)
const look = menu().find(o => String(o.id) === 'm:2')
if (look) {
  const out = game.handle({ op: 'choose', state, choice: look.id })
  console.log('打量他：' + (out.text ?? '').trim())
}
