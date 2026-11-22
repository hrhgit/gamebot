// 临时验证：给小孩面包，她怎么道谢。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, whereIs } from '../engine/model.mjs'

const game = await createGame()
const world = game.world
let id = game.newGame(1)
const state = game.get(id)
setValueFact(state, 'at', PLAYER, whereIs(state, 'char:child_ti'))
// 面包放玩家手上
state.facts = state.facts.filter(fact => !fact.startsWith('holder(item:bread'))
state.facts.push('holder(item:bread, player)')
state.ui = { mode: 'walk' }
id = game.add(state)

const open = game.handle({ op: 'choose', state: id, choice: 'open:char:child_ti' })
id = open.state
const give = game.handle({ op: 'choices', state: id }).choices.find(choice => choice.label === '给东西')
id = game.handle({ op: 'choose', state: id, choice: give.id }).state
const bread = game.handle({ op: 'choices', state: id }).choices.find(choice => choice.label.includes('面包'))
const step = game.handle({ op: 'choose', state: id, choice: bread.id })
console.log(step.text)
