// Revisit sites through real numbered routes found by the final walk.
import { readFileSync, writeFileSync } from 'node:fs'
import { open, replay } from '../../kit/lib.mjs'

const { game, model } = await open('fix')
const walk = JSON.parse(readFileSync('sol/walk-fix.json', 'utf8'))
const cases = [
  ['throne', 'loc:castle_hall', ['open:item:castle_throne', '看椅背上刻的是什么'], /交缠的鹿角/],
  ['bell', 'loc:castle_tower_top', ['open:item:castle_bell', '看钟上的字'], /一人不醒，一国得雨/],
  ['bell-ring', 'loc:castle_tower_top', ['open:item:castle_bell', '敲一下'], /敲响了守夜钟/],
  ['pulse', 'loc:king_chamber', ['open:char:king', '试试他的脉搏'], /试了试奥德里克的脉搏/],
  ['sleeping-gift', 'loc:king_chamber', ['open:char:king'], /奥德里克/],
  ['grave', 'loc:barrow_stone', ['open:item:barrow_marker', '念碑上的字'], /二十一道横杠/],
  ['locked', 'loc:castle_kitchen_door', ['open:item:lock', '打开'], /还锁着/],
]
for (const [name, location, actions, expected] of cases) {
  const route = walk.locations[location]
  if (!route) throw new Error(`${location} 无路径`)
  const result = replay(game, route)
  if (result.broken !== null) throw new Error(`${location} 路径中断`)
  let state = result.stateId
  const picks = [...route.picks]
  let outcome = { text: result.texts.at(-1) }
  for (const key of actions) {
    const choices = game.choicesOf(game.get(state)).choices
    const index = choices.findIndex(choice => choice.id === key || choice.label === key)
    if (index < 0) throw new Error(`${name} 缺少 ${key}`)
    outcome = game.choose(game.get(state), choices[index].id)
    state = outcome.state
    picks.push(index + 1)
  }
  const snapshot = game.get(state)
  const choices = game.choicesOf(snapshot).choices.map(choice => choice.label)
  if (!expected.test(outcome.text) || (name === 'sleeping-gift' && choices.includes('给东西'))) {
    throw new Error(`${name} 结果不符：${outcome.text}`)
  }
  const log = { seed: route.seed, picks }
  writeFileSync(`sol/replays/site-${name}.json`, JSON.stringify(log) + '\n')
  console.log(JSON.stringify({ name, ...log, text: outcome.text, step: outcome.step,
    here: model.whereIs(snapshot, model.PLAYER), menu: choices }))
}
