// 走一遍：按一串选项驱动引擎，每一步打出玩家看到的文字。
// 除了具体的 choice，还认三种指令：
//   "?"              看一下现在能选什么（带 id）
//   "goto:loc:xxx"   自己算路走过去（BFS 过 data/world 的出口）
//   "find:char:xxx"  走到这个人或这件东西所在的那一格
// 不进检查，只是我在内容侧复核用的（api.mjs 走不通的地方它都能走）。
import { createGame } from '../engine/game.mjs'
import { readFileSync, readdirSync } from 'node:fs'

const world = { locations: {}, items: {}, characters: {} }
for (const file of readdirSync('data/world').sort()) {
  const data = JSON.parse(readFileSync(`data/world/${file}`, 'utf8'))
  if (data.locations) Object.assign(world.locations, data.locations)
  if (data.items) Object.assign(world.items, data.items)
  if (data.characters) Object.assign(world.characters, data.characters)
}
const byName = new Map(Object.entries(world.locations).map(([id, loc]) => [loc.name, id]))
const exitTo = (raw) => (typeof raw === 'string' ? raw : raw?.to)

// 从一整段文字里找“走到了哪儿”。不看第一行——有时候第一行是别的话。
// 注意：到达句和描写常常在同一行（“你往西走到了荒丘·旧壕。一条浅沟……”），
// 所以名字要截到第一个句号为止。
function locFrom(text) {
  for (const line of String(text ?? '').split('\n')) {
    const hit = /走到了([^。\n]+)/.exec(line)
    if (!hit) continue
    const id = byName.get(hit[1].trim())
    if (id) return id
  }
  return null
}

function route(from, to) {
  const queue = [[from, []]]
  const seen = new Set([from])
  while (queue.length) {
    const [id, moves] = queue.shift()
    if (id === to) return moves
    for (const [dir, raw] of Object.entries(world.locations[id]?.exits ?? {})) {
      const next = exitTo(raw)
      if (next && world.locations[next] && !seen.has(next)) {
        seen.add(next)
        queue.push([next, [...moves, dir]])
      }
    }
  }
  return null
}

function whereThing(id) {
  const thing = world.items?.[id] ?? world.characters?.[id]
  if (!thing) return null
  if (thing.at) return thing.at
  if (thing.holder) return world.characters?.[thing.holder]?.at ?? null
  return null
}

const game = await createGame()
let state = game.handle({ op: 'new', seed: 1 }).state
let here = 'loc:village_road_fork'
const plan = JSON.parse(process.argv[2] ?? '[]')
const quiet = process.argv.includes('--quiet')

function say(step, choice, answer) {
  if (answer.error) {
    console.log(`[${step}] ${choice}  ✗ ${answer.error}`)
    return
  }
  // 引擎的 `choose` 回答里没有 `choices`：菜单要另问一次。
  // 之前只认 `answer.choices`，所以「打开东西后的那一屏」只打描述、不打选项——
  // 驱动不了，就被当成“世界缺这一层”。是工具欠的，不是世界欠的。
  const following = !answer.choices && answer.state
    ? (game.handle({ op: 'choices', state: answer.state }).choices ?? [])
    : answer.choices
  if (following) {
    if (answer.text && !quiet) console.log(answer.text.split('\n').map((l) => `      ${l}`).join('\n'))
    console.log(`[${step}] ${choice}  → ${following.map((c) => `${c.id}(${c.label})`).join(' / ')}`)
    return
  }
  if (answer.choices) {
    // 只打 id 和标签的对照，不再打「可选：」——那三个字是我工具的格式，不是玩家看到的界面；
    // 之前拿它当游戏原话去喂 player_reaction，得出的"界面贴脸"有一半是在说我自己。
    console.log(`[${step}] ${choice}  → ${answer.choices.map((c) => `${c.id}(${c.label})`).join(' / ')}`)
    return
  }
  console.log(`[${step}] ${choice}`)
  if (answer.text && !quiet) console.log(answer.text.split('\n').map((l) => `      ${l}`).join('\n'))
}

let step = 0
for (const raw of plan) {
  step++
  if (raw === '?') {
    say(step, '（看一看）', game.handle({ op: 'choices', state }))
    continue
  }

  let target = null
  if (raw.startsWith('goto:')) target = raw.slice(5)
  else if (raw.startsWith('find:')) {
    target = whereThing(raw.slice(5))
    if (!target) {
      console.log(`[${step}] ${raw}  ✗ 不知道那东西在哪儿`)
      continue
    }
  }

  if (target) {
    // 先退出任何菜单：说完一句话之后还留在说话/菜单里，直接 move 会被当成句型选项。
    for (let guard = 0; guard < 4; guard++) {
      const now = game.handle({ op: 'choices', state })
      const list = now.choices ?? []
      if (list.some((c) => c.id.startsWith('move:')) || list.some((c) => c.id === 'wait')) break
      if (!list.some((c) => c.id === 'cancel')) break
      const out = game.handle({ op: 'choose', state, choice: 'cancel' })
      if (out.state) state = out.state
    }
    const moves = route(here, target)
    if (!moves) {
      console.log(`[${step}] ${raw}  ✗ 从 ${here} 没有路`)
      continue
    }
    console.log(`[${step}] ${raw}  → ${moves.length} 步`)
    for (const dir of moves) {
      const answer = game.handle({ op: 'choose', state, choice: `move:${dir}` })
      if (answer.state) state = answer.state
      console.log(`      ${dir}: ${String(answer.text ?? '').split('\n').join('\n         ')}`)
      here = locFrom(answer.text) ?? here
      if (!answer.step) {
        console.log('      ✗ 走不过去了')
        break
      }
    }
    continue
  }

  // 参数可以是 id，也可以是**玩家看到的标签**（b6 两次、b2 一次都因为传标签被当成 unknown-choice）。
  const options = (game.handle({ op: 'choices', state }).choices ?? [])
  const picked = options.find((c) => c.id === raw) ?? options.find((c) => c.label === raw)
  if (!picked) {
    console.log(`[${step}] ${raw}  ✗ 这一屏没有它。现在的选项：${options.map((c) => c.label).join(' / ')}`)
    continue
  }
  const answer = game.handle({ op: 'choose', state, choice: picked.id })
  say(step, raw, answer)
  if (answer.state) state = answer.state
  if (raw.startsWith('move:')) here = locFrom(answer.text) ?? here
}
console.log(`\n最终 state=${state}  位置=${here}`)


