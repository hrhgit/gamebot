// 临时验证：把秘密说破，听的人怎么反应。
import { createGame } from '../engine/game.mjs'
import { PLAYER, addFact, setValueFact, whereIs } from '../engine/model.mjs'

const game = await createGame()
const world = game.world
const cases = [
  ['char:caravan_master', 'secret:caravan_lost'],
  ['char:ferryman', 'secret:notice_back'],
  ['char:steward', 'secret:contract_terms'],
  ['char:queen', 'secret:kings_sleep'],
  ['char:steward', 'secret:kings_sleep'],
  ['char:old_priest', 'secret:kings_sleep'],
]

for (const [target, secret] of cases) {
  let id = game.newGame(1)
  const state = game.get(id)
  addFact(state, `knows(player, ${secret})`)
  setValueFact(state, 'at', PLAYER, whereIs(state, target))
  state.ui = { mode: 'walk' }
  id = game.add(state)
  const choices = () => game.handle({ op: 'choices', state: id })
  const go = choice => { const step = game.handle({ op: 'choose', state: id, choice: choice.id }); id = step.state; return step }

  const open = choices().choices.find(choice => choice.id === `open:${target}`)
  if (!open) { console.log('找不到', world.name(target)); continue }
  go(open)
  go(choices().choices.find(choice => choice.label === '说话'))
  go(choices().choices.find(choice => choice.id === 't:tell'))
  const pred = choices().choices.find(choice => choice.id === 'p:tell.know')
  if (!pred) { console.log(world.name(target), '没有“说谁知道什么”这个说法'); continue }
  go(pred)
  go(choices().choices.find(choice => choice.id === 'w0:player' || choice.label === '你'))
  const secretChoice = choices().choices.find(choice => choice.id === `w1:${secret}`)
  if (!secretChoice) { console.log(world.name(target), '说不出这个秘密'); continue }
  const step = go(secretChoice)
  console.log(`【${world.name(target)}】${step.text.split('\n').slice(1).join(' ').slice(0, 200)}`)
  if (secret.startsWith('secret:kings_sleep') && target === 'char:queen') {
    console.log('  女王的门现在通了吗：', game.get(id).facts.includes('queen_lets_you_in(player)'))
  }
}
