// 临时验证：开局跟 8 个“会说新闻”的人各打一次招呼，看是不是都能听到国王的事。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, whereIs } from '../engine/model.mjs'

const game = await createGame()
const world = game.world
const tellers = ['char:child_ti', 'char:ferryman', 'char:smith', 'char:innkeeper', 'char:old_priest', 'char:tax_collector', 'char:minstrel', 'char:message_runner']

for (const target of tellers) {
  let id = game.newGame(1)
  const state = game.get(id)
  const at = whereIs(state, target)
  if (!at) { console.log(target, '找不到'); continue }
  setValueFact(state, 'at', PLAYER, at)
  state.ui = { mode: 'walk' }
  id = game.add(state)

  const open = game.handle({ op: 'choose', state: id, choice: `open:${target}` })
  id = open.state
  const talk = game.handle({ op: 'choices', state: id }).choices.find(choice => choice.label === '说话')
  id = game.handle({ op: 'choose', state: id, choice: talk.id }).state
  let said = null
  for (const choice of ['t:greet', 'p:greet.where', null]) {
    const available = game.handle({ op: 'choices', state: id })
    const pickId = choice ?? available.choices[0].id
    const step = game.handle({ op: 'choose', state: id, choice: pickId })
    if (step.said) { said = step; break }
    id = step.state
  }
  const replies = (said?.replies ?? []).map(reply => world.name(reply.by)+":"+reply.sentence)
  const heard = replies.some(line => line.includes('asleep(char:king)'))
  console.log(`${world.name(target).padEnd(10, '　')} 说出国王的事：${heard ? '✓' : '✗'}  ${replies.join(' / ')}`)
}
