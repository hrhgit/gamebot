// 「往下看」和「看里面」的第二眼：同一个动作对同一个对象，三次文字不能一样，也不能回到第一眼。
//
// 引擎那边由 `secondEye(state, key, first, second, fallback)` 管（a2 按我的规格做的）：
//   第 1 眼 = 展开后的 desc（动态的）；第 2 眼 = 对象的 `text`；第 3 眼起 = 兜底句；没 `text` 就第 2 眼起兜底。
// 这条检查盯的是**内容+引擎合起来的效果**：井里那三眼是不是真的三句、井桶两次是不是真的两句。
//
//   node checks/a1-second-eye.mjs
//
// 退出码：0 全过；1 世界坏了；2 这条检查自己坏了。
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'

const problems = []
const lines = []
const say = text => lines.push(text)
const problem = text => problems.push(text)

const game = await createGame()
const where = state => (game.get(state).facts.find(fact => fact.startsWith('at(player, ')) ?? '').slice('at(player, '.length).replace(')', '')

function choose(state, wanted) {
  const choice = game.handle({ op: 'choices', state }).choices.find(item => item.id === wanted || String(item.label) === wanted)
  if (!choice) { problem(`菜单里没有「${wanted}」`); return null }
  return game.handle({ op: 'choose', state, choice: choice.id }).state
}

function seat(place) {
  const state = game.newGame(101)
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' }
  return game.add(fresh)
}

function openItem(state, namePart) {
  const choice = game.handle({ op: 'choices', state }).choices.find(item => String(item.label).includes(namePart))
  if (!choice) { problem(`屏上没有「${namePart}」`); return null }
  return game.handle({ op: 'choose', state, choice: choice.id }).state
}

function toWalk(state) {
  let current = state
  for (let i = 0; i < 10 && game.handle({ op: 'choices', state: current }).mode !== 'walk'; i++) {
    const cancel = game.handle({ op: 'choices', state: current }).choices.find(item => item.id === 'cancel')
    if (!cancel) break
    current = game.handle({ op: 'choose', state: current, choice: cancel.id }).state
  }
  return current
}

/** 对同一个对象把同一个动作做 times 次，返回每次看到的文字。 */
function repeat(state, itemName, actionPart, times) {
  const seen = []
  let current = state
  for (let i = 0; i < times; i++) {
    current = toWalk(current)
    const inside = openItem(current, itemName)
    if (!inside) return seen
    const action = game.handle({ op: 'choices', state: inside }).choices.find(item => String(item.label).includes(actionPart))
    if (!action) { problem(`「${itemName}」里没有「${actionPart}」`); return seen }
    const answer = game.handle({ op: 'choose', state: inside, choice: action.id })
    seen.push(String(answer.text ?? '').split('\n').filter(line => line.trim() && !line.startsWith('（掷出')).join(' / '))
    current = answer.state
  }
  return seen
}

// ---------- 一、井台「往下看」三眼 ----------
{
  const state = seat('loc:square_well')
  if (where(state) !== 'loc:square_well') problem(`一：没站到井台，停在 ${where(state)}`)
  else {
    const seen = repeat(state, '村里的井', '往下看', 3)
    if (seen.length !== 3) problem('一：井台的「往下看」点不到三次')
    else {
      if (seen[0] === seen[1]) problem('一：第一眼和第二眼一样（第二眼没有落到井壁那一层）')
      if (seen[1] === seen[2]) problem('一：第二眼和第三眼一样（兜底没有生效）')
      if (seen[2] === seen[0]) problem('一：第三眼又回到第一眼')
      if (!seen[2].includes('还是那样')) problem(`一：第三眼不是兜底句：${seen[2].slice(0, 60)}`)
      else say(`一、井台往下看三眼各不相同：${seen.map(t => t.slice(0, 18)).join(' → ')}`)
    }
  }
}

// ---------- 二、井桶「看里面」两眼 ----------
{
  const state = seat('loc:square_well')
  const seen = repeat(state, '井桶', '看里面', 2)
  if (seen.length !== 2) problem('二：井桶的「看里面」点不到两次')
  else if (seen[0] === seen[1]) problem('二：井桶看两次一样（第二次没有换一层的说法）')
  else say(`二、井桶看里面两眼不同：${seen[0].slice(0, 16)} → ${seen[1].slice(0, 16)}`)
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n第二眼的两处都成立：往下看三眼不同、看里面两眼不同。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
