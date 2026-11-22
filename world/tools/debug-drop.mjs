// 临时验证：把戒指放下、再捡回来，left_on_the_altar 这条事实跟着人走。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'

const game = await createGame()
const world = game.world
let id = game.newGame(1)
const state = game.get(id)
setValueFact(state, 'at', PLAYER, 'loc:lake_altar')
state.facts = state.facts.filter(fact => !fact.startsWith('holder(item:silver_ring'))
state.facts.push('holder(item:silver_ring, player)')
state.ui = { mode: 'walk' }
id = game.add(state)

const choices = () => game.handle({ op: 'choices', state: id })
const go = choice => { const step = game.handle({ op: 'choose', state: id, choice: choice.id }); id = step.state; return step }
const facts = () => game.get(id).facts.filter(fact => fact.includes('left_on_the_altar'))

console.log('放下前：', facts().join(' / ') || '（没有）')
go(choices().choices.find(choice => choice.id === 'open:player'))
go(choices().choices.find(choice => choice.label.includes('银戒指')))
const dropped = go(choices().choices.find(choice => choice.label === '放下'))
console.log(dropped.text.split('\n')[0])
console.log('放下后：', facts().join(' / ') || '（没有）')

const altar = choices().choices.find(choice => choice.id === 'open:item:silver_ring')
if (!altar) { console.log('祭台上看不到戒指，可选：', choices().choices.map(choice => choice.id).join(', ')); process.exit(0) }
go(altar)
const take = choices().choices.find(choice => choice.label === '拿起')
const back = go(take)
console.log(back.text.split('\n')[0])
console.log('捡回来之后：', facts().join(' / ') || '（没有，说明事实撤掉了）')
