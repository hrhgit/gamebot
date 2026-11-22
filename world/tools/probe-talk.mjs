// 说话链路的探针：不开浏览器、不起子进程，直接 import 引擎，模拟一次“走到人跟前 → 说话 → 填完一句”。
// 用来查 talk.mjs 和引擎接得对不对、回话格式对不对。
//
//   node tools/probe-talk.mjs
//   node tools/probe-talk.mjs char:ferryman   指名找谁说话

import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, whereIs } from '../engine/model.mjs'

const wanted = process.argv[2]
const teleportFirst = process.argv.includes('--teleport')
const game = await createGame()
const world = game.world

let state = game.newGame(1)
const say = text => console.log(text)
const choices = id => game.handle({ op: 'choices', state: id })

// --teleport：直接挪到那个人所在的地方（世界大、路上有 gate 或者挡路的敌人时用）
const jumpTo = target => {
  const at = whereIs(game.get(state), target)
  if (!at) return false
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, at)
  fresh.ui = { mode: 'walk' }
  state = game.add(fresh)
  return true
}

// 先在地方图上找最近的一个能说话的人，再一格一格走过去。
const startPlace = whereIs(game.get(state), PLAYER)
const targetPerson = wanted
  ? wanted
  : null
const queue = [{ place: startPlace, path: [] }]
const visited = new Set([startPlace])
let route = null
let foundTarget = targetPerson
while (queue.length && !route) {
  const item = queue.shift()
  const here = world.people.filter(person => person.id !== PLAYER && world.isPerson(person.id) && whereIs(game.get(state), person.id) === item.place)
  const pick = targetPerson ? here.find(person => person.id === targetPerson) : here[0]
  if (pick) foundTarget = pick.id
  if (pick) { route = item.path; break }
  for (const [direction, next] of Object.entries(world.things.get(item.place)?.exits ?? {})) {
    if (visited.has(next)) continue
    visited.add(next)
    queue.push({ place: next, path: [...item.path, direction] })
  }
}

if (teleportFirst && foundTarget) { jumpTo(foundTarget); route = [] }
if (!route || !foundTarget) {
  say(targetPerson ? `走不到 ${world.name(targetPerson)} 那里。` : '从开局出发没找到能说话的人。')
  process.exitCode = 1
} else {
  const DIRECTION_LABEL = { north: '北', east: '东', south: '南', west: '西', up: '上', down: '下' }
  for (const direction of route) {
    const answer = choices(state)
    const move = answer.choices.find(choice => choice.id === `move:${direction}`)
    if (!move) break
    state = game.handle({ op: 'choose', state, choice: move.id }).state
  }
  const atPlace = whereIs(game.get(state), PLAYER)
  say(`你走到${world.things.get(atPlace)?.name ?? atPlace}（${route.length} 步）。`)

  const menu = choices(state)
  const open = menu.choices.find(choice => choice.id === `open:${foundTarget}`)
  if (!open) {
    say(`${world.name(foundTarget)} 不在这里。`)
    process.exitCode = 1
  } else {
    const menuState = game.handle({ op: 'choose', state, choice: open.id }).state
    const talk = choices(menuState).choices.find(item => item.label === '说话')
    if (!talk) {
      say(`对 ${world.name(foundTarget)} 没有“说话”。`)
      process.exitCode = 1
    } else {
      const found = { state: game.handle({ op: 'choose', state: menuState, choice: talk.id }).state, target: foundTarget }
      say(`对着 ${world.name(found.target)} 说话。`)

      const fill = (start, pick) => {
        let current = start
        const trail = []
        for (let guard = 0; guard < 12; guard++) {
          const answer = choices(current)
          if (answer.mode !== 'talk') return { error: `不是 talk 模式：${answer.mode}`, trail }
          trail.push({ slot: answer.slot, options: answer.choices.filter(choice => choice.kind === 'word') })
          const choice = pick ? pick(answer) : answer.choices[0]
          const result = game.handle({ op: 'choose', state: current, choice: choice.id })
          if (!result || result.error) return { error: result?.error ?? '没有回答', trail }
          if (result.said !== undefined) return { said: result.said, replies: result.replies, text: result.text, trail }
          current = result.state
        }
        return { error: '一直说不完', trail }
      }

      const baseline = fill(found.state)
      for (const [index, step] of (baseline.trail ?? []).entries()) {
        const words = step.options
        say(`第 ${index + 1} 个空（${step.slot.name}）有 ${words.length} 个词：${words.slice(0, 6).map(word => word.label).join('、')}${words.length > 6 ? '……' : ''}`)
      }
      if (baseline.error) {
        say(`失败：${baseline.error}`)
        process.exitCode = 1
      } else {
        say(`说完：${baseline.said}`)
        say(`玩家看到的：\n${baseline.text}`)
        say(`回答：${(baseline.replies ?? []).map(reply => `${world.name(reply.by)}：${reply.sentence}`).join(' / ') || '（没有回话）'}`)

        // 换第 2 个空的词，回话应当不一样
        const step = baseline.trail?.[1]
        if (step && step.options.length > 1) {
          const alternate = fill(found.state, answer => (answer.slot.index === 1 ? step.options[1] : answer.choices[0]))
          if (!alternate.error) {
            say(`换一句：${alternate.said}`)
            say(`回答：${(alternate.replies ?? []).map(reply => `${world.name(reply.by)}：${reply.sentence}`).join(' / ') || '（没有回话）'}`)
            const same = JSON.stringify(baseline.replies) === JSON.stringify(alternate.replies)
            say(same ? '两句的回答一样 —— 这条不行。' : '两句的回答不同。')
            if (same) process.exitCode = 1
          }
        }
      }
    }
  }
}
