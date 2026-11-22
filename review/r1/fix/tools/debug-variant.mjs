// 临时验证（走真引擎）：走开的结局 + 戒指留在祭台上，界碑老人说的是不是“你没带着它”。
import { createGame } from '../engine/game.mjs'
import { PLAYER, addFact, setValueFact, whereIs } from '../engine/model.mjs'

const game = await createGame()
const world = game.world

async function greetWith(extra) {
  let id = game.newGame(1)
  const state = game.get(id)
  state.facts = state.facts.filter(fact => !fact.startsWith('stage(story:main'))
  addFact(state, 'stage(story:main, stage:ending)')
  addFact(state, 'ending(story:main, ending:walked_away)')
  for (const fact of extra) addFact(state, fact)
  state.numbers['stage_index(story:main)'] = 4
  setValueFact(state, 'at', PLAYER, whereIs(state, 'char:border_guard'))
  state.ui = { mode: 'walk' }
  id = game.add(state)

  const choices = () => game.handle({ op: 'choices', state: id })
  const go = choice => { const step = game.handle({ op: 'choose', state: id, choice: choice.id }); id = step.state; return step }
  go(choices().choices.find(choice => choice.id === 'open:char:border_guard'))
  go(choices().choices.find(choice => choice.label === '说话'))
  for (const wanted of ['t:greet', 'p:greet.where', null]) {
    const list = choices()
    const pickId = wanted ?? list.choices[0].id
    const step = go({ id: pickId })
    if (step.said) { console.log(step.text); return }
  }
}

console.log('—— 戒指留在祭台上 ——')
await greetWith(['left_on_the_altar(item:silver_ring)'])
console.log('\n—— 戒指没留在祭台上 ——')
await greetWith([])
