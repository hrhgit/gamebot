import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'

const game = await createGame()
let state = game.newGame(7)
const fresh = game.get(state)
setValueFact(fresh, 'at', PLAYER, 'loc:castle_outer')
state = game.add(fresh)

const labels = () => (game.handle({ op: 'choices', state }).choices ?? []).map(one => `${one.label} [${one.id.slice(0, 12)}]`)
console.log('外庭：', labels().join(' / '))

const menu = game.handle({ op: 'choices', state }).choices ?? []
const captain = menu.find(one => String(one.id).startsWith('open:char:captain'))
state = game.handle({ op: 'choose', state, choice: captain.id }).state
console.log('打开洛德：', labels().join(' / '))

const ask = (game.handle({ op: 'choices', state }).choices ?? []).find(one => one.id === 'm:3')
const out = game.handle({ op: 'choose', state, choice: ask.id })
state = out.state
console.log('--- 说的话 ---')
console.log(out.text)
console.log('--- 玩家手上 ---: ' + (game.handle({ op: 'choices', state }).choices ?? []).find(one => String(one.id) === 'open:player')?.label)

const facts = game.get(state).facts.filter(f => f.includes('roster_page'))
console.log('roster_page 相关事实：', facts.join(' | ') || '（没有）')
