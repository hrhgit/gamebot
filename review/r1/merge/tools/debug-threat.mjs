// 临时验证：威胁一个人，对方怎么回、玩家那句话现在长什么样。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, whereIs } from '../engine/model.mjs'

const game = await createGame()
const world = game.world

for (const target of ['char:child_ti', 'char:smith', 'char:border_guard']) {
  let id = game.newGame(1)
  const state = game.get(id)
  setValueFact(state, 'at', PLAYER, whereIs(state, target))
  state.ui = { mode: 'walk' }
  id = game.add(state)
  id = game.handle({ op: 'choose', state: id, choice: `open:${target}` }).state
  const talk = game.handle({ op: 'choices', state: id }).choices.find(choice => choice.label === '说话')
  id = game.handle({ op: 'choose', state: id, choice: talk.id }).state
  const step1 = game.handle({ op: 'choose', state: id, choice: 't:threaten' })
  id = step1.state
  const pred = game.handle({ op: 'choices', state: id }).choices[0]
  id = game.handle({ op: 'choose', state: id, choice: pred.id }).state
  const word = game.handle({ op: 'choices', state: id }).choices[0]
  const step = game.handle({ op: 'choose', state: id, choice: word.id })
  console.log(`【${world.name(target)}】\n${step.text}\n`)
}
