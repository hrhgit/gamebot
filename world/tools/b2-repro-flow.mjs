import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, hasFact } from '../engine/model.mjs'

const game = await createGame()
let state = game.newGame(13)
const go = place => {
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  state = game.add(fresh)
}
const menu = () => game.handle({ op: 'choices', state }).choices ?? []
const pick = (matcher, note) => {
  const found = matcher(menu())
  if (!found) { console.log('✗ 没有这一项：' + note + ' → ' + menu().map(o => o.label).join(' / ')); return false }
  state = game.handle({ op: 'choose', state, choice: found.id }).state
  return true
}
const has = fact => hasFact(game.get(state), fact)
const open = who => pick(list => list.find(o => String(o.id) === `open:${who}`), who)

go('loc:castle_outer')
open('char:captain')
pick(list => list.find(o => o.id === 'm:3'), '名册')
console.log('手上有没有名册：' + (has('holder(item:roster_page, player)') ? '有 ✓' : '没有 ✗'))
state = game.handle({ op: 'choose', state, choice: 'cancel' }).state
state = game.handle({ op: 'choose', state, choice: 'cancel' }).state

// 去洼地弄点信任：喂面包 + 坐下
go('loc:pinewood_hollow')
open('char:deserter')
for (let round = 0; round < 8 && !has('wals_trusts(player)'); round++) {
  const labels = menu().map(o => o.label)
  if (labels.includes('把吃的放在他脚边，不看他')) pick(list => list.find(o => o.label === '把吃的放在他脚边，不看他'), '喂面包')
  else if (labels.includes('在离他三步的地方坐下来')) pick(list => list.find(o => o.label === '在离他三步的地方坐下来'), '坐下')
  else break
  while (menu().some(o => o.id === 'cancel')) state = game.handle({ op: 'choose', state, choice: 'cancel' }).state
  open('char:deserter')
}
console.log('有没有信任：' + (has('wals_trusts(player)') ? '有 ✓' : '没有 ✗'))
while (menu().some(o => o.id === 'cancel')) state = game.handle({ op: 'choose', state, choice: 'cancel' }).state

go('loc:castle_outer')
open('char:captain')
const labels = menu().map(o => o.label)
console.log('洛德这一屏：' + labels.join(' / '))
console.log('「说林子里住着一个人」：' + (labels.includes('说林子里住着一个人') ? '在 ✓' : '不在 ✗'))
