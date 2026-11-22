// 临时验证：八条支线，把要的东西交给对的人，看那句“了了”和奖励事实。
import { createGame } from '../engine/game.mjs'
import { PLAYER, addFact, setValueFact, whereIs } from '../engine/model.mjs'

const game = await createGame()
const world = game.world
const cases = [
  ['quest:oar', 'char:ferryman', 'item:iron_band'],
  ['quest:iron', 'char:smith', 'item:iron_ingot'],
  ['quest:letter', 'char:innkeeper', 'item:burnt_letter'],
  ['quest:notice', 'char:child_ti', 'item:blank_paper'],
  ['quest:tally', 'char:ghost_soldier', 'item:tally_stone'],
  ['quest:bone', 'char:witch', 'item:human_bone'],
  ['quest:herb', 'char:royal_healer', 'item:lake_water'],
  ['quest:dog', 'char:dog', 'item:bread'],
]

for (const [quest, target, item] of cases) {
  let id = game.newGame(1)
  const state = game.get(id)
  addFact(state, `holder(${item}, player)`)
  setValueFact(state, 'at', PLAYER, whereIs(state, target))
  state.ui = { mode: 'walk' }
  id = game.add(state)
  const choices = () => game.handle({ op: 'choices', state: id })
  const go = choice => { const step = game.handle({ op: 'choose', state: id, choice: choice.id }); id = step.state; return step }

  const open = choices().choices.find(choice => choice.id === `open:${target}`)
  if (!open) { console.log(`【${quest}】找不到 ${world.name(target)}`); continue }
  go(open)
  const give = choices().choices.find(choice => choice.label === '给东西')
  if (!give) { console.log(`【${quest}】${world.name(target)} 的菜单里没有“给东西”（做不到）`); continue }
  go(give)
  const pick = choices().choices.find(choice => choice.id === `pick:${item}` || choice.label.includes(world.name(item)))
  if (!pick) { console.log(`【${quest}】给东西的下一层没有 ${world.name(item)}`); continue }
  const step = go(pick)
  const done = game.get(id).facts.includes(`done(${quest})`)
  console.log(`【${quest}】${done ? '✓' : '✗'} ${step.text.split('\n').slice(1).join(' ').slice(0, 60)}`)
}
