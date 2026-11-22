// 「通用完成句」清单：把玩家放到每一个地方，点开每一件东西、每一个人的菜单，
// 把每个不掷骰的动作真做一遍，看反馈是不是只有一句复述动作的话。
//
// 为什么要有这条：试玩复核里反复出现「摸了摸渡口的狗，只得到『你摸了摸渡口的狗』」
// 「翻了摊子，只得到『你翻一翻摊子』」——动作做了，世界没有反应。
// 这类句子在数据里看不出来：兜底句是引擎生成的（`actionWords`），规则没写就没有。
// 所以只能真跑一遍，拿引擎的兜底句去比对。
//
// 判据：输出和兜底句**一字不差**，就算「只复述动作」。故意留白的（她想一会儿、
// 你走到半路停住）不会等于兜底句，不会误报。
//
// 跑法：node checks/a2-voice.mjs [--all]
//   默认只打印清单（提醒，不影响退出码）；
//   --all 连「扫了多少东西」的明细一起打。

import { createGame } from '../engine/game.mjs'
import { PLAYER, thingsAt } from '../engine/model.mjs'

const all = process.argv.includes('--all')

const game = await createGame()
const seed = 1
const base = JSON.parse(JSON.stringify(game.get(game.handle({ op: 'new', seed }).state)))
const AT_PLAYER = /^at\(player, .+\)$/

/** 同一份开局状态，只把玩家挪到另一个地方。地方、人、东西的在场都由 at(...) 事实决定。 */
function stateAt(placeId, stage) {
  const state = JSON.parse(JSON.stringify(base))
  state.facts = state.facts.filter(fact => !AT_PLAYER.test(fact))
  state.facts.push(`at(player, ${placeId})`)
  if (stage) {
    state.facts = state.facts.filter(fact => !/^stage\(story:main, /.test(fact))
    state.facts.push(`stage(story:main, ${stage})`)
  }
  state.ui = { mode: 'walk' }
  return state
}

// 主线阶段：有些反应挂在阶段上（第一次去国王寝宫那样点不出线索，是在「查原因」里才有）。
// 清单里先按开局状态算，再把这些行拿到每个阶段下重试一次，免得把「阶段还没到」报成「没写反应」。
const STAGES = ['rumor', 'road', 'castle', 'cause']

const normalize = text => String(text ?? '').split('\n').map(line => line.trim()).filter(Boolean).join('\n')

function fallbackOf(action, target) {
  const definition = game.world.behaviors.actions?.[action]
  return normalize(game.actionWords(action, { actor: PLAYER, target }, definition).join('\n'))
}

const rows = []
let places = 0
let objects = 0
let actions = 0
const skipped = new Map()

/** 同一项动作在一个地方重跑一次；返回输出（去空行）。 */
function runEntry(row, stage) {
  const state = stateAt(row.placeId, stage)
  if (row.kind === 'place') return { text: normalize(game.apply(state, `place:${row.index}`).text) }
  game.apply(state, `open:${row.target}`)
  if (state.ui?.mode !== 'menu' || !state.ui?.frames?.length) return null
  return { text: normalize(game.apply(state, `m:${row.index}`).text) }
}

for (const place of game.world.places) {
  const probe = stateAt(place.id)
  const placeEntries = game.menuEntries(probe, place.id)
  const targets = thingsAt(probe, place.id).filter(id => id !== PLAYER && game.world.things.has(id))
  places += 1

  // 这一格自己的动作（井、钟、桥栏这类钉在地上的东西）：没有“打开”这一步。
  placeEntries.forEach((entry, index) => {
    if (!entry.does) return
    const state = stateAt(place.id)
    const result = game.apply(state, `place:${index}`)
    const text = normalize(result.text)
    actions += 1
    if (text && text === fallbackOf(entry.does, place.id)) {
      rows.push({ kind: 'place', placeId: place.id, place: place.name, target: place.id,
        who: game.world.name(place.id), index, label: entry.label, action: entry.does, text })
    }
  })

  for (const target of targets) {
    objects += 1
    const state = stateAt(place.id)
    let entries
    try {
      entries = game.menuEntries(state, target)
    } catch {
      skipped.set('菜单打不开', (skipped.get('菜单打不开') ?? 0) + 1)
      continue
    }
    for (const [index, entry] of entries.entries()) {
      if (!entry.does) continue
      // 要再选一样东西的动作（用钥匙、给东西）：检查找不到“选哪一样”的上下文，跳过并计数。
      if (game.world.behaviors.actions?.[entry.does]?.opens === 'pick_held_item') {
        skipped.set('要先选一样东西', (skipped.get('要先选一样东西') ?? 0) + 1)
        continue
      }
      const run = stateAt(place.id)
      game.apply(run, `open:${target}`)
      // 开菜单成不成，看的是 ui，不是那句话——对人说「老周就在你面前。」，对东西可能什么都不说。
      if (run.ui?.mode !== 'menu' || !run.ui?.frames?.length) {
        skipped.set('打不开的菜单', (skipped.get('打不开的菜单') ?? 0) + 1)
        continue
      }
      const result = game.apply(run, `m:${index}`)
      const text = normalize(result.text)
      actions += 1
      if (!text) { skipped.set('没有输出', (skipped.get('没有输出') ?? 0) + 1); continue }
      if (text === fallbackOf(entry.does, target)) {
        rows.push({ kind: 'menu', placeId: place.id, place: place.name, target,
          who: game.world.name(target), index, label: entry.label, action: entry.does, text })
      }
    }
  }
}

// 阶段重试：只在某个阶段才有反应的行，不算“没写”。
const stageOnly = []
const gaps = []
for (const row of rows) {
  const stage = STAGES.find(candidate => {
    const answer = runEntry(row, candidate)
    return answer?.text && answer.text !== fallbackOf(row.action, row.target)
  })
  if (stage) stageOnly.push({ ...row, stage })
  else gaps.push(row)
}

const byAction = new Map()
for (const row of gaps) {
  if (!byAction.has(row.action)) byAction.set(row.action, [])
  byAction.get(row.action).push(row)
}

console.log(`扫了 ${places} 个地方、${objects} 个对象、${actions} 个动作；只得到通用完成句的：${gaps.length} 处。`)
if (stageOnly.length) {
  console.log(`另有 ${stageOnly.length} 处只在某个主线阶段才有反应（阶段：${[...new Set(stageOnly.map(row => row.stage))].join('、')}），不算没写。`)
}
for (const [action, list] of [...byAction.entries()].sort((a, b) => b[1].length - a[1].length)) {
  console.log(`\n${action}（${list.length} 处，例：${list[0].text}）`)
  for (const row of (all ? list : list.slice(0, 8))) {
    console.log(`  · ${row.place}｜${row.who}｜${row.label}`)
  }
  if (!all && list.length > 8) console.log(`  …还有 ${list.length - 8} 处`)
}
if (skipped.size) {
  console.log('')
  for (const [why, count] of skipped) console.log(`跳过：${why} ${count} 个（计数，不算问题）`)
}
console.log(gaps.length ? `\n${gaps.length} 处动作做了等于没做（提醒：不是每条都要写反应，但玩家点开的是它）。` : '\n没有只复述动作的地方。')
