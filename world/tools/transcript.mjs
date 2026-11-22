// 一次对话的完整记录：走过去、连着说几句话，把玩家看到的每一段文字打印出来，最后附上对方记住的东西。
//
//   node tools/transcript.mjs                跟最近的一个人说 4 句（各用不同句型）
//   node tools/transcript.mjs char:old_priest

import { createGame } from '../engine/game.mjs'
import { PLAYER, whereIs } from '../engine/model.mjs'

const wanted = process.argv[2]
const game = await createGame()
const world = game.world
let state = game.newGame(7)
const choices = id => game.handle({ op: 'choices', state: id })
const name = id => world.name(id)

// 走到最近的一个能说话的人跟前
const start = whereIs(game.get(state), PLAYER)
const queue = [{ place: start, path: [] }]
const visited = new Set([start])
let route = null
let target = null
while (queue.length && !route) {
  const item = queue.shift()
  const here = world.people.filter(person => person.id !== PLAYER && world.isPerson(person.id) && whereIs(game.get(state), person.id) === item.place)
  const pick = wanted ? here.find(person => person.id === wanted) : here[0]
  if (pick) { target = pick.id; route = item.path; break }
  for (const [direction, next] of Object.entries(world.things.get(item.place)?.exits ?? {})) {
    if (visited.has(next)) continue
    visited.add(next)
    queue.push({ place: next, path: [...item.path, direction] })
  }
}

if (!target) {
  console.log(wanted ? `走不到 ${name(wanted)} 那里。` : '没有能说话的人。')
  process.exit(1)
}

for (const direction of route) {
  const move = choices(state).choices.find(choice => choice.id === `move:${direction}`)
  if (!move) break
  const step = game.handle({ op: 'choose', state, choice: move.id })
  state = step.state
  // **整段，不是第一行**：一句话后面常跟着“这里有人”“他接了半句”，只印第一行会让人以为那里是空的。
  console.log(`> ${String(step.text ?? '').split('\n').filter(Boolean).join('\n  ')}`)
}

console.log(`\n（你站在 ${name(whereIs(game.get(state), PLAYER))}，${name(target)} 在跟前。）`)

const menuState = game.handle({ op: 'choose', state, choice: `open:${target}` }).state
const talkEntry = choices(menuState).choices.find(choice => choice.label === '说话')
if (!talkEntry) { console.log(`${name(target)} 没得谈。`); process.exit(1) }
state = game.handle({ op: 'choose', state: menuState, choice: talkEntry.id }).state

// 连着说几句：先打招呼（这条最容易把主线带起来），其余按菜单顺序取，词都取第一个
const allTypes = choices(state).choices.filter(choice => choice.kind === 'word').map(choice => choice.id)
const types = [...allTypes.filter(id => id === 't:greet'), ...allTypes.filter(id => id !== 't:greet')]
void allTypes
for (const type of types.slice(0, 4)) {
  let current = state
  let first = true
  for (let guard = 0; guard < 12; guard++) {
    const answer = choices(current)
    if (answer.mode !== 'talk') break
    const pick = first ? type : answer.choices[0].id
    first = false
    const step = game.handle({ op: 'choose', state: current, choice: pick })
    if (step.said !== undefined) {
      console.log(`\n你：${String(step.text ?? '').split('\n').filter(Boolean).join('\n    ')}`)
      state = step.state
      break
    }
    current = step.state
  }
  // 每句说完都要重新进菜单继续说话
  const after = game.handle({ op: 'choices', state })
  if (after.mode !== 'talk') {
    const again = game.handle({ op: 'choose', state, choice: `open:${target}` }).state
    const entry = game.handle({ op: 'choices', state: again }).choices.find(choice => choice.label === '说话')
    if (entry) state = game.handle({ op: 'choose', state: again, choice: entry.id }).state
  }
  void after
}

console.log(`\n=== ${name(target)} 记住的最近几条`)
const memory = game.get(state).memory[target] ?? []
for (const entry of memory.slice(-6)) {
  console.log(`  ${entry.step} 拍  ${entry.saw ? `看见 ${entry.saw}` : `听见 ${entry.said}（${entry.by}）`}`)
}

const final = game.get(state)
console.log(`\n=== 这一局：第 ${final.step} 拍，主线阶段 ${final.stage}，idle ${final.idle}`)
const wakes = final.facts.filter(fact => fact.startsWith('stage(') || fact.startsWith('ending('))
for (const fact of wakes) console.log(`  ${fact}`)
