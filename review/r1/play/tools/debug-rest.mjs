// 临时验证整条链：捡起烧了一半的信 → 给玛尔塔 → 后堂的床出现「睡一觉」→ 睡 → 天亮。
import { createGame } from '../engine/game.mjs'
import { PLAYER, addFact, setValueFact, whereIs } from '../engine/model.mjs'

const game = await createGame()
const world = game.world
let id = game.newGame(1)
const state = game.get(id)

const choices = () => game.handle({ op: 'choices', state: id })
const go = choice => { const step = game.handle({ op: 'choose', state: id, choice: choice.id }); id = step.state; return step }

// 1. 去南巷把那半张信捡起来
setValueFact(state, 'at', PLAYER, 'loc:south_lane_mid')
state.ui = { mode: 'walk' }
id = game.add(state)
const openLetter = choices().choices.find(choice => choice.id === 'open:item:burnt_letter')
if (!openLetter) { console.log('南巷看不到那半张信；可选：', choices().choices.map(choice => choice.id).join(', ')); process.exit(0) }
go(openLetter)
const take = choices().choices.find(choice => choice.label === '拿起')
if (!take) { console.log('信拿不起来（只有）：', choices().choices.map(choice => choice.label).join(' / ')); process.exit(0) }
console.log('拿起信：', go(take).text.split('\n')[0])

// 2. 给玛尔塔
setValueFact(game.get(id), 'at', PLAYER, whereIs(game.get(id), 'char:innkeeper'))
game.get(id).ui = { mode: 'walk' }
id = game.add(game.get(id))
go(choices().choices.find(choice => choice.id === 'open:char:innkeeper'))
go(choices().choices.find(choice => choice.label === '给东西'))
const give = go(choices().choices.find(choice => choice.id === 'pick:item:burnt_letter'))
console.log('交给玛尔塔：', give.text.split('\n')[1]?.slice(0, 50) ?? give.text.split('\n')[0])

// 3. 后堂那张床
setValueFact(game.get(id), 'at', PLAYER, 'loc:inn_back')
game.get(id).ui = { mode: 'walk' }
id = game.add(game.get(id))
go(choices().choices.find(choice => choice.id === 'open:item:inn_bed'))
const bed = choices().choices.map(choice => choice.label)
console.log('床的选项：', bed.join(' / '))
const sleep = choices().choices.find(choice => choice.label.includes('睡'))
if (!sleep) { console.log('没有“睡一觉”——支线奖励没接上'); process.exit(0) }
console.log('睡：', go(sleep).text.replace(/\n/g, ' | '))
