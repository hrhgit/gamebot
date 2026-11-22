// 临时验证：打量一个人时，他手边在做什么会不会显示出来。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, whereIs } from '../engine/model.mjs'

const game = await createGame()
const world = game.world
let id = game.newGame(1)
const state = game.get(id)

for (const target of ['char:smith', 'char:innkeeper', 'char:queen', 'char:border_guard']) {
  const at = whereIs(state, target)
  if (!at) continue
  const fresh = structuredClone(game.get(id))
  setValueFact(fresh, 'at', PLAYER, at)
  fresh.ui = { mode: 'walk' }
  let sid = game.add(fresh)
  const open = game.handle({ op: 'choose', state: sid, choice: `open:${target}` })
  sid = open.state
  const look = game.handle({ op: 'choices', state: sid }).choices.find(choice => choice.label.startsWith('打量'))
  if (!look) { console.log(world.name(target), '没有打量'); continue }
  const result = game.handle({ op: 'choose', state: sid, choice: look.id })
  console.log(`【${world.name(target)}】\n${result.text}\n`)
}
