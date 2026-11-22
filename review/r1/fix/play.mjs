// 命令行试玩：输入一个编号做一件事，看世界的反应。
//
//   node play.mjs              开始新的一局（种子 1）
//   node play.mjs --seed 7     换一个种子
//   node play.mjs --scene      只打印当前场景和选项（给脚本、给 player_reaction 试看用）
//   node play.mjs --scene --steps 3   自动往下走三步再打印
//
// 输入：
//   数字        选第几项
//   look        再报一遍现在能选什么
//   who         这里都有谁、手上有什么
//   quit        退出
// 每一行输入就是一次选择；世界跟着走一拍（取消、进菜单、选词不算一拍）。

import { createInterface } from 'node:readline'
import { createGame } from './engine/game.mjs'
import { whereIs, thingsAt, heldBy, exitList, descOf, PLAYER } from './engine/model.mjs'
import { drawMap } from './engine/map.mjs'

const args = process.argv.slice(2)
const option = name => {
  const at = args.indexOf(name)
  return at >= 0 ? args[at + 1] : undefined
}
const seed = Number(option('--seed') ?? 1) || 1
const sceneOnly = args.includes('--scene')
const steps = Number(option('--steps') ?? 0)
const verbose = args.includes('--verbose')

const game = await createGame()
const begun = game.handle({ op: 'new', seed })
let stateId = begun.state
const current = () => game.get(stateId)

let lastKey = null

function sceneLines() {
  const state = current()
  const here = whereIs(state, PLAYER)
  const place = game.world.things.get(here)
  const head = verbose ? `—— 第 ${state.step} 拍 · ${place?.name ?? here} ——` : `—— ${place?.name ?? here} ——`
  const lines = [head, descOf(state, place)]
  const characters = thingsAt(state, here).filter(id => id !== PLAYER && game.world.isCharacter(id))
  const people = characters.filter(id => game.world.isPerson(id))
  const others = characters.filter(id => !game.world.isPerson(id))
  const objects = thingsAt(state, here)
    .filter(id => id !== PLAYER && !game.world.isCharacter(id) && !game.world.things.get(id)?.fixed)
  if (people.length) lines.push(`人：${people.map(id => game.world.name(id)).join('、')}`)
  if (others.length) lines.push(`${people.length ? '还有' : '这儿有'}：${others.map(id => game.world.name(id)).join('、')}`)
  if (objects.length) lines.push(`东西：${objects.map(id => game.world.name(id)).join('、')}`)
  const held = heldBy(state, PLAYER)
  if (held.length) lines.push(`你手上：${held.map(id => game.heldLabel(state, id)).join('、')}`)
  const exits = exitList(place).map(exit => `${game.render.directionText(exit.direction)}：${game.world.name(exit.to)}`)
  if (exits.length) lines.push(`路：${exits.join('　')}`)
  lines.push(`生命 ${state.numbers['health(player)'] ?? 10} · ${game.timeWord(state)}`)
  const map = drawMap(state, game.world)
  if (map.length) lines.push('', ...map.map(row => `  ${row}`))
  return lines
}

/** 报一遍现在的情况和能选什么；场景没变就不重复报。 */
function render(force = false) {
  const state = current()
  const here = whereIs(state, PLAYER)
  const key = `${state.step}|${here}|${(state.ui?.frames ?? []).length}`
  const lines = []
  if (force || key !== lastKey) lines.push(...sceneLines())
  lastKey = key
  const answer = game.handle({ op: 'choices', state: stateId })
  if (answer.mode === 'talk') lines.push(`【现在填：${answer.slot.name}】`)
  if (answer.mode === 'menu') lines.push('【菜单】')
  answer.choices.forEach((choice, index) => lines.push(`  ${String(index + 1).padStart(2)}. ${choice.label}`))
  if (lines.length) console.log(lines.join('\n'))
  return answer.choices
}

if (sceneOnly) {
  render(true)
  for (let i = 0; i < steps; i++) {
    const answer = game.handle({ op: 'choices', state: stateId })
    if (!answer.choices.length) break
    const result = game.handle({ op: 'choose', state: stateId, choice: answer.choices[0].id })
    if (result.error) break
    stateId = result.state
    if (result.text) console.log(`\n${result.text}`)
  }
  if (steps) { console.log(''); render(true) }
  process.exit(0)
}

console.log('（输入编号做一件事。look 再看一遍，who 看这里有什么，quit 退出。）\n')
console.log(begun.text)
console.log('')
let choices = render(true)

const input = createInterface({ input: process.stdin, crlfDelay: Infinity })
input.on('line', line => {
  const text = line.trim()
  if (!text) return
  if (text === 'quit' || text === 'exit') { input.close(); return }
  if (text === 'look' || text === 'l') { choices = render(true); return }
  if (text === 'who') {
    const state = current()
    const here = whereIs(state, PLAYER)
    const ids = thingsAt(state, here).filter(id => id !== PLAYER)
    console.log(`这里：${ids.map(id => `${game.world.name(id)}（${id}）`).join('、') || '空的'}`)
    console.log(`手上：${heldBy(state, PLAYER).map(id => `${game.world.name(id)}（${id}）`).join('、') || '什么也没有'}`)
    return
  }
  const index = Number(text)
  if (!Number.isInteger(index) || index < 1 || index > choices.length) {
    console.log('没有这一项。')
    return
  }
  const result = game.handle({ op: 'choose', state: stateId, choice: choices[index - 1].id })
  if (result.error) { console.log(`出错：${result.error}`); return }
  stateId = result.state
  if (result.text) console.log(`\n${result.text}`)
  console.log('')
  choices = render()
})
