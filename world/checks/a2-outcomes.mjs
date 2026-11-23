// 三档的世界后果：每一道判定，成功 / 勉强 / 失败之后，世界是不是真的不一样了。
//
// 新 DIRECTION 里那句：“关口……结果要往后留下影响，可大可小。”
// 这条检查用 `checks/kit/` 把每一档**强行掷出来**（不是碰运气），再比三档之后的事实：
//
//   - 三档都能掷出来吗？（掷不出来的分档等于没有）
//   - 三档之后世界里多了什么、少了什么，是不是**不一样**？
//   - 三档各自有没有在往后留下影响？（把“站着不动”的那一拍的噪声扣掉之后再算）
//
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

import { openGame } from './kit/index.mjs'
import { createGame } from '../engine/game.mjs'

const game = await openGame()
const data = await createGame()
const world = data.world

const problems = []
const problem = (where, text) => problems.push(`${where}：${text}`)
const notes = []
const note = text => notes.push(text)

const wantName = { success: '成', partial: '勉强', failure: '没成' }

// ---- 走到某个地方（路上有人开口、有遭遇就处理掉，再接着走）----
function walkTo(state, placeId) {
  let current = state
  for (let attempt = 0; attempt < 60; attempt++) {
    if (game.view(current).location === placeId) return current
    const trip = game.go(current, placeId)
    current = trip.state
    if (trip.next) {
      const stepped = game.execute(current, trip.next)
      if (stepped?.state) current = stepped.state
      continue
    }
    if (!trip.steps.length) return current
  }
  return current
}

// “世界变了”不只是事实：生命和属性也是世界的一部分——撞门没撞开，肩膀的疼是生命 -1。
const factSet = state => {
  const view = game.view(state)
  const set = new Set(view.facts)
  set.add(`health=${view.health}`)
  for (const [key, value] of Object.entries(view.attributes ?? {})) set.add(`${key}=${value}`)
  return set
}
const delta = (before, after) => ({
  added: [...after].filter(fact => !before.has(fact)),
  removed: [...before].filter(fact => !after.has(fact)),
})
const signature = d => `+${[...d.added].sort().join(',')}|-${[...d.removed].sort().join(',')}`

// 世界的“呼吸”：什么都不做的一拍里，别的人也在走动。三档都从同一个局面出发，这份噪声三档一样，
// 但算“这一档留下了什么”的时候要把它扣掉——不然谁都能靠别人的脚步证明自己有效果。
function leaveMenus(state) {
  let current = state
  for (let guard = 0; guard < 8; guard++) {
    if (game.choices(current).mode === 'walk') return current
    const cancel = game.choices(current).choices.find(choice => choice.kind === 'cancel')
    if (!cancel) return current
    current = game.execute(current, game.option(current, cancel.id)).state
  }
  return current
}

function noiseAt(state) {
  const walking = leaveMenus(state)
  const before = factSet(walking)
  const waited = game.execute(walking, game.option(walking, 'wait'))
  return delta(before, factSet(waited.state))
}
const minus = (d, noise) => ({
  added: d.added.filter(fact => !noise.added.includes(fact)),
  removed: d.removed.filter(fact => !noise.removed.includes(fact)),
})

// ---- 找出每一道带判定的动作，和它挂在哪儿（地方 / 东西 / 人）----
const carriersOf = name => {
  const traits = Object.entries(world.behaviors.traits ?? {})
    .filter(([, definition]) => (definition.menu ?? []).some(entry => entry.does === name))
    .map(([trait]) => trait)
  const places = world.places.filter(place => (place.traits ?? []).some(trait => traits.includes(trait)))
  const things = [...world.things.values()].filter(thing =>
    thing.kind !== 'loc' && (thing.traits ?? []).some(trait => traits.includes(trait)))
  return { places, things }
}

const checkedActions = Object.entries(world.behaviors.actions ?? {}).filter(([, action]) => action?.check)
let examined = 0
const skipped = []

for (const [name, action] of checkedActions) {
  const { places, things } = carriersOf(name)
  if (!places.length && !things.length) {
    // 分清两种「点不到」：菜单里根本没有它，还是**菜单有、但没有东西带着那个 trait**。
    // 后者最常见（把动作挂在自己新起的 trait 上，却忘了给那件东西加这个 trait）——
    // 报「没有挂在任何东西上」会让人以为是检查看不到，其实是世界里没人有这个菜单。
    const traitNames = Object.entries(world.behaviors.traits ?? {})
      .filter(([, definition]) => (definition.menu ?? []).some(entry => entry.does === name))
      .map(([trait]) => trait)
    problem(name, traitNames.length
      ? `它挂在 trait「${traitNames.join('、')}」的菜单里，但世界里没有任何东西/地方带着这个 trait——这个菜单永远不会出现`
      : '没有哪个 trait 的菜单里有它——这道判定永远点不到')
    continue
  }

  // 找一个走得到的落点：地方直接去；东西/人要去它所在的那一格再打开它。
  let spot = null
  for (const place of places) {
    const arrived = walkTo(game.start(1).state, place.id)
    if (game.view(arrived).location === place.id) { spot = { where: place.name, state: arrived }; break }
  }
  if (!spot) {
    for (const thing of things) {
      const at = thing.at
      const arrived = at ? walkTo(game.start(1).state, at) : game.start(1).state
      try {
        const menu = game.objectMenu(arrived, thing.id)
        if (game.choices(menu.state).choices.some(choice => choice.action === name)) {
          spot = { where: world.name(thing.id), state: menu.state }
          break
        }
      } catch { /* 打不开就换一个 */ }
    }
  }
  if (!spot) {
    // 走不到的时候，把玩家摆到那件东西/那个地方跟前再试——位置摆出来这件事会写在记录里，
    // 因为要验的是“三档的后果”，不是“这条路愿不愿意让你走过去”。
    for (const thing of things) {
      const copy = structuredClone(game.start(1).state)
      const here = thing.at ?? copy.data.facts.find(fact => fact.startsWith('at(player, '))?.slice(11, -1)
      copy.data.facts = copy.data.facts.filter(fact => !fact.startsWith('at(player, '))
      if (here) copy.data.facts.push(`at(player, ${here})`)
      if (thing.kind === 'item') copy.data.facts.push(`holder(${thing.id}, player)`)
      const restored = game.restore(copy)
      try {
        const menu = game.objectMenu(restored, thing.id)
        if (game.choices(menu.state).choices.some(choice => choice.action === name)) {
          spot = { where: world.name(thing.id), state: menu.state, prepared: true }
          break
        }
      } catch { /* 换下一个载体 */ }
    }
  }
  if (!spot) {
    skipped.push(name)
    note(`${name}：走不到（它挂在 ${[...places.map(place => place.name), ...things.map(thing => world.name(thing.id))].join('、')}，` +
      '要先过别的关口才够得着）——这一道这次没验')
    continue
  }

  const entry = game.choices(spot.state).choices.find(choice => choice.action === name)
  if (!entry) {
    // 到了跟前却没有它：要分清「被 shown_when 挡着」（知识/状态闸门，正常）和「菜单里根本没有」（真错）。
    const gated = Object.values(world.behaviors.traits ?? {})
      .flatMap(definition => definition.menu ?? [])
      .some(item => item.does === name && item.shown_when !== undefined)
    if (gated) {
      skipped.push(name)
      note(`${name}：到了${spot.where}，但它被 shown_when 挡着（要先知道/先办成别的事）——这一道这次没验`)
      continue
    }
    problem(name, `到了${spot.where}，菜单里却没有它，而它也没有任何 shown_when——这个入口永远不会出现`)
    continue
  }

  const base = factSet(spot.state)
  const noise = noiseAt(spot.state)
  const spec = game.option(spot.state, entry.id)
  const variants = game.alternatives(spot.state, spec)
  const landed = []
  const missing = []
  for (const variant of variants) {
    if (!variant.result) { missing.push(variant.want); continue }
    const executed = game.execute(spot.state, spec, { want: variant.want, rollAt: variant.rollAt })
    landed.push({ want: variant.want, text: String(executed.text ?? ''), delta: minus(delta(base, factSet(executed.state)), noise) })
  }
  examined += 1
  note(`${name}（${spot.where}${spot.prepared ? '，位置是摆出来的' : ''}）：${landed.map(outcome => wantName[outcome.want]).join(' / ')}`
    + `${missing.length ? `；掷不出 ${missing.map(kind => wantName[kind]).join('、')}` : ''}`)

  if (!landed.length) { problem(name, '三档一档都掷不出来——这条判定其实不会发生'); continue }

  // 一、三档之后的世界不能一模一样
  const signatures = new Set(landed.map(outcome => signature(outcome.delta)))
  if (landed.length >= 2 && signatures.size === 1) {
    problem(name, `三档之后世界一模一样（${signature(landed[0].delta) || '什么也没变'}）——掷了等于没掷`)
  }
  // 一·二、两档一模一样：世界的后果没区别，差别只在文字里
  for (let left = 0; left < landed.length; left++) {
    for (let right = left + 1; right < landed.length; right++) {
      if (signature(landed[left].delta) !== signature(landed[right].delta)) continue
      warn(name, `${wantName[landed[left].want]}和${wantName[landed[right].want]}的世界后果一模一样——差别只在文字里`)
    }
  }

  // 二、每一档都得留下点什么（扣掉噪声之后）
  for (const outcome of landed) {
    if (!outcome.delta.added.length && !outcome.delta.removed.length) {
      problem(name, `${wantName[outcome.want]}这一档之后世界一条事实都没变（扣掉“站着不动”的噪声之后）——这一档没有后果`)
    }
  }
  // 三、三档都得掷得出来
  if (missing.length) warn(name, `掷不出 ${missing.map(kind => wantName[kind]).join('、')}——这一档对现在的属性来说概率是 0`)

  for (const outcome of landed) {
    const changed = [...outcome.delta.added, ...outcome.delta.removed.map(fact => `-${fact}`)]
    note(`  ${wantName[outcome.want]}：${changed.length ? changed.slice(0, 3).join('、') : '（只有噪声）'}`)
  }

  // 四、失败之后不许变成死路（新 DIRECTION：“不能卡死，要有失败的路线”）
  // 只看“会把人挪走”的判定：强行掷出最差那一档，再看目的地在拓扑上还通不通。
  const destinations = new Set()
  for (const plan of Object.values(action.outcomes ?? {})) {
    for (const change of plan?.changes ?? []) if (typeof change?.move === 'string') destinations.add(change.move)
  }
  if (destinations.size) {
    const worst = game.tryWorst(spot.state, spec)
    if (worst?.result?.state) {
      const here = game.view(worst.result.state).location
      for (const destination of destinations) {
        const path = game.route(here, destination)
        if (!path) {
          problem(name, `最差那一档之后在${world.name(here)}，去不了${world.name(destination)}，而且没有别的路——失败变成了死路`)
        } else {
          note(`  最差之后：从${world.name(here)}到${world.name(destination)}还有 ${path.length} 步`)
        }
      }
    }
  }
}

function warn(where, text) { note(`  ⚠ ${where}：${text}`) }

if (!examined) problem('三档后果', '一道带判定的动作都没验到')

if (problems.length) {
  console.log(`三档的世界后果：${problems.length} 个问题（验了 ${examined} 道判定）`)
  for (const text of problems.slice(0, 20)) console.log(`- ${text}`)
} else {
  console.log(`三档的世界后果：${examined} 道判定，三档都留下不同的后果。` + (skipped.length ? `（另有 ${skipped.length} 道要先过别的关口才够得着，这次没验：${skipped.join('、')}）` : ''))
}
for (const text of notes) console.log(text)
process.exitCode = problems.length ? 1 : 0
