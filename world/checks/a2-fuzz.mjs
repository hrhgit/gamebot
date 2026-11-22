// a2 的检查：乱按也能玩下去。
//
// 固定种子、伪随机地连点 400 下（走、开菜单、说半句话、取消、对付敌人……），看引擎会不会崩：
//   - 每个请求都得有回答，不能是 {"error": ...}
//   - 有 choice 的都要能选，选完 answer 的形状要对
//   - 同样种子跑两遍，每一步的 text / choices 必须一样
// 顺带看主线阶段有没有在推、生命有没有守住 0 以上。
//
// 退出码 0 表示没问题。

// 这条检查自己挂掉（变量名、空引用、逻辑错）的时候要说清楚：**是脚本坏了，不是世界坏了。**
// 退出码：0 = 都过了，1 = 世界坏了，2 = 检查自己坏了。
process.on('uncaughtException', error => {
  console.log('这条检查自己坏了（不是世界坏了）：' + (error?.message ?? error))
  console.log(String(error?.stack ?? '').split('\n').slice(0, 4).join('\n'))
  process.exit(2)
})
process.on('unhandledRejection', error => {
  console.log('这条检查自己坏了（不是世界坏了）：' + (error?.message ?? error))
  process.exit(2)
})

import { isDeepStrictEqual } from 'node:util'
import { createGame } from '../engine/game.mjs'
import { exitList, whereIs, setValueFact } from '../engine/model.mjs'

// checks/base.mjs 认的形状：只有这三种 mode、这些 kind。
const PROTOCOL = { walk: ['move', 'open'], menu: ['pick', 'cancel'], talk: ['word', 'cancel'] }

const problems = []
const problem = (text) => { if (problems.length < 30) problems.push(text) }
const random = seed => {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

function verify(answer, where) {
  if (!answer || typeof answer !== 'object') return problem(`${where}：回答不是对象`)
  if (answer.error) return problem(`${where}：${answer.error}`)
  if (typeof answer.state !== 'string') problem(`${where}：state 不是字符串`)
  if (typeof answer.step !== 'boolean') problem(`${where}：step 不是真假`)
  if (typeof answer.text !== 'string') problem(`${where}：text 不是字符串`)
  if ('said' in answer && typeof answer.said !== 'string') problem(`${where}：said 不是字符串`)
  if ('replies' in answer && !Array.isArray(answer.replies)) problem(`${where}：replies 不是数组`)
  else for (const reply of answer.replies ?? []) {
    if (typeof reply?.by !== 'string' || typeof reply?.sentence !== 'string') problem(`${where}：replies 有一项不成样子`)
  }
}

/** 每个地方离最近的“敌人”有多远：乱按的时候按它往那边走，才压得到掷骰子那条路。 */
function foeDistance(game) {
  const starts = game.world.people.filter(person => person.id !== 'player' && (person.traits ?? []).includes('foe')).map(person => whereIs(game.get(game.newGame(1)), person.id)).filter(Boolean)
  const distance = new Map()
  let frontier = starts
  for (const start of starts) distance.set(start, 0)
  let level = 0
  while (frontier.length) {
    level++
    const next = []
    for (const where of frontier) {
      for (const exit of exitList(game.world.things.get(where))) {
        if (distance.has(exit.to)) continue
        distance.set(exit.to, level)
        next.push(exit.to)
      }
    }
    frontier = next
  }
  return distance
}
/** 乱按里带一点偏向：四成的时候优先挑“能说话 / 能开菜单 / 能选词 / 能打”的选项，把对话和战斗也压到。 */
function pickChoice(choices, roll, strategyLabels) {
  if (roll() < 0.4) {
    const words = choices.filter(choice => choice.kind === 'word' && choice.kind !== 'cancel')
    if (words.length) return words[Math.floor(roll() * words.length)]
    // 先试敌人的办法：不然掷骰子、掉血、挡路这条路根本走不到。
    const fight = choices.filter(choice => strategyLabels?.has(choice.label))
    if (fight.length) return fight[Math.floor(roll() * fight.length)]
    const persons = choices.filter(choice => choice.kind === 'open' && choice.id.includes('char:'))
    if (persons.length) return persons[Math.floor(roll() * persons.length)]
    const opens = choices.filter(choice => choice.kind === 'open')
    if (opens.length) return opens[Math.floor(roll() * opens.length)]
    const picks = choices.filter(choice => choice.kind === 'pick')
    if (picks.length) return picks[Math.floor(roll() * picks.length)]
  }
  return choices[Math.floor(roll() * choices.length)]
}

function play(game, seed, steps, startAt) {
  const roll = random(seed * 7919)
  // 敌人的办法长什么样（按 label 认），好让乱按也会去打架。
  const strategyLabels = new Set(Object.values(game.world.behaviors.encounters ?? {}).flatMap(list => (list ?? []).map(item => item.label)).filter(Boolean))
  const distance = foeDistance(game)
  let state = game.newGame(seed)
  // 有一局干脆从“挡路的敌人跟前”开始：不然随机漫步几乎走不到桥和狼那儿，
  // 掷骰子、掉血、挡路这几条路一整局都压不到。
  if (startAt) setValueFact(game.get(state), 'at', 'player', startAt)
  const trace = []
  const walked = new Set()
  const stages = new Set()
  let spoke = 0
  let finished = 0
  let fights = 0
  for (let i = 0; i < steps; i++) {
    const answer = game.handle({ op: 'choices', state })
    if (answer.error) { problem(`seed ${seed} 第 ${i} 步 choices：${answer.error}`); break }
    if (!Array.isArray(answer.choices)) { problem(`seed ${seed} 第 ${i} 步 choices 不是数组`); break }
    if (!answer.choices.length) break
    // 协议的形状（和 checks/base.mjs 同一套）：mode 合法、每一项的 kind 在这个 mode 允许的集合里、
    // 非 walk 的最后一项是唯一取消。**我加一个字段就弄红过四项基础检查**，所以在这儿天天验。
    if (!PROTOCOL[answer.mode]) problem(`seed ${seed} 第 ${i} 步 mode 非法：${answer.mode}`)
    else {
      const wrongKind = answer.choices.filter(item => !PROTOCOL[answer.mode].includes(item.kind)
        || typeof item.id !== 'string' || typeof item.label !== 'string')
      if (wrongKind.length) problem(`seed ${seed} 第 ${i} 步（${answer.mode}）有不符合协议的选项：${JSON.stringify(wrongKind).slice(0, 120)}`)
      if (new Set(answer.choices.map(item => item.id)).size !== answer.choices.length) problem(`seed ${seed} 第 ${i} 步选项 id 重复`)
      if (answer.mode !== 'walk') {
        const last = answer.choices.at(-1)
        if (last?.kind !== 'cancel' || answer.choices.slice(0, -1).some(item => item.kind === 'cancel')) {
          problem(`seed ${seed} 第 ${i} 步（${answer.mode}）取消项不在最后或不止一个`)
        }
      }
    }
    const choice = (() => {
      // 四分之一的时候往“有敌人”的方向走，不然随机漫步几乎走不到桥和狼那儿。
      if (roll() < 0.25) {
        const moves = answer.choices.filter(item => item.kind === 'move')
        if (moves.length) {
          const here = whereIs(game.get(state), 'player')
          const exits = exitList(game.world.things.get(here))
          const step = direction => exits.find(exit => exit.direction === direction)?.to
          const options = moves.map(move => ({ move, to: step(String(move.id).slice(5)) })).filter(item => item.to)
          const closer = options.filter(item => distance.has(item.to) && distance.get(item.to) < (distance.get(here) ?? Infinity))
          if (closer.length) return closer[Math.floor(roll() * closer.length)].move
          return moves[Math.floor(roll() * moves.length)]
        }
      }
      return pickChoice(answer.choices, roll, strategyLabels)
    })()
    const result = game.handle({ op: 'choose', state, choice: choice.id })
    verify(result, `seed ${seed} 第 ${i} 步选 ${choice.id}`)
    if (result.error) break
    if (result.said) { spoke++; finished++ }
    if (choice.kind === 'pick' && result.text.includes('掷出')) fights++
    // 玩家看得到的文字里不该出现程序用的名字（char:ferryman、loc:forge）：那就是漏翻译了。
    const leaked = (result.text ?? '').match(/\b(?:char|loc|item|role|mood|secret|story|outcome):[a-z_]+/g)
    if (leaked) problem(`seed ${seed} 第 ${i} 步的文字里有生 id：${[...new Set(leaked)].join('、')}`)
    // 文字本身的三类硬伤：没填的模板、类型写错、连着两个标点。
    const text = String(result.text ?? '')
    if (/\$\w+/.test(text)) problem(`seed ${seed} 第 ${i} 步的文字里有没填的变量：${text.match(/\$\w+/)[0]}`)
    if (/undefined|null|\[object Object\]|unknown/.test(text)) {
      problem(`seed ${seed} 第 ${i} 步的文字里有没渲染好的东西：${text.match(/undefined|null|\[object Object\]|unknown/)[0]}`)
    }
    // 没翻译成中文的谓词（`heading(我, 那个地方)` 这种）：玩家不该看见这个形状。
    const rawCall = text.match(/[a-z_]{2,}\([^)\n]{1,40}\)/)
    if (rawCall) problem(`seed ${seed} 第 ${i} 步的文字里有没翻译的谓词：${rawCall[0]}`)
    const doubled = text.match(/([，。？！、])\1/)
    if (doubled) problem(`seed ${seed} 第 ${i} 步的文字里连着两个标点：「${doubled[0]}」`)
    const current = game.get(result.state)
    stages.add(current.stage)
    const health = current.numbers['health(player)']
    if (typeof health === 'number' && health < 0) problem(`seed ${seed} 第 ${i} 步生命变成 ${health}`)
    walked.add(whereIs(game.get(result.state), 'player'))
    trace.push({ choice: choice.id, text: result.text, said: result.said, replies: result.replies })
    state = result.state
  }
  return { trace, stages, spoke, finished, fights, places: walked }
}

const gameA = await createGame()
const gameB = await createGame()

let totalSteps = 0
let totalSpoke = 0
let totalFights = 0
const stages = new Set()
const places = new Set()
for (const seed of [1, 2, 3]) {
  // 有一局从桥南、有一局从狼窝边上开始：不然随机漫步几乎走不到敌人那儿，
  // 掷骰子、掉血、挡路这几条路一整局都压不到。
  const startAt = seed === 2 ? 'loc:bridge_span_s' : seed === 3 ? 'loc:pinewood_trail' : undefined
  const first = play(gameA, seed, 400, startAt)
  const second = play(gameB, seed, 400, startAt)
  totalSteps += first.trace.length
  totalSpoke += first.spoke
  totalFights += first.fights
  for (const stage of first.stages) stages.add(stage)
  for (const place of first.places ?? []) places.add(place)
  if (first.trace.length !== second.trace.length) problem(`seed ${seed}：两遍走的步数不一样（${first.trace.length} / ${second.trace.length}）`)
  for (let i = 0; i < Math.min(first.trace.length, second.trace.length); i++) {
    const a = first.trace[i]
    const b = second.trace[i]
    if (!isDeepStrictEqual(a, b)) { problem(`seed ${seed} 第 ${i + 1} 步两遍不一样：${a.choice} / ${b.choice}`); break }
  }
}

console.log(`三个种子各 400 下：共 ${totalSteps} 步，走过 ${places.size} 个不同的地方，说了 ${totalSpoke} 句话，掷了 ${totalFights} 次骰子，走到过的阶段：${[...stages].join('、') || '无'}。`)
// “没有发现问题”只有在真的去过一些地方之后才有资格成立——
// 一个在原地打转的随机游走也能跑满 1200 步、什么都不报。
if (places.size < 10) problem(`随机游走只走到了 ${places.size} 个地方——这局其实在原地打转，“没有发现问题”不算数`)
for (const text of problems) console.log(`- ${text}`)
console.log(problems.length ? `${problems.length} 个问题。` : '没有发现问题。')
process.exitCode = problems.length ? 1 : 0
