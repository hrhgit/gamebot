// 用地图找路，但每一条边都由引擎亲自走。
import { actionSpec, execute } from './actions.mjs'
import { namedMatch } from './engine.mjs'

export function route(engine, from, to, allowed) {
  const previous = new Map([[from, null]])
  const queue = [from]
  for (let index = 0; index < queue.length && !previous.has(to); index++) {
    const here = queue[index]
    for (const edge of engine.exits(here)) {
      if (previous.has(edge.id) || (allowed && !allowed.has(edge.id))) continue
      previous.set(edge.id, { ...edge, from: here })
      queue.push(edge.id)
    }
  }
  if (!previous.has(to)) return null
  const path = []
  for (let current = to; current !== from;) {
    const edge = previous.get(current)
    path.push(edge)
    current = edge.from
  }
  return path.reverse()
}

function goTarget(engine, from, query, allowed, experience) {
  const locations = engine.locations.filter(place => !allowed || allowed.has(place.id))
  const exact = locations.filter(place => place.name === query)
  if (exact.length > 1) {
    const exits = new Set(engine.exits(from).map(exit => exit.id))
    const adjacent = exact.filter(place => exits.has(place.id))
    if (adjacent.length === 1) return adjacent[0]
  }
  try {
    return namedMatch(locations, query, experience ? '到过的地方' : '地图')
  } catch (error) {
    // 「找不到」和「你还没到过」是两件事：地图上有、只是没去过时，说清是后者，
    // 否则玩家会去核对名字（试玩 9 玩家 2 就是这样被绕了一下）。
    const elsewhere = engine.locations.find(place => place.name === query || place.id === query)
    if (elsewhere) {
      throw new Error(`「${elsewhere.name}」不在这局已经到过的地方里——赶路只能去去过的地方，`
        + '没去过的那一格得自己从旁边的出口走过去')
    }
    throw error
  }
}

export function navigate(engine, initial, command, query, { allowed, visibleOnly = false, displayed = [] } = {}) {
  let state = initial
  const start = engine.view(state)
  const experience = visibleOnly || Boolean(allowed)
  const steps = []
  let next
  const target = command === 'go'
    ? goTarget(engine, start.location, query, allowed, experience)
    : namedMatch(experience ? [...start.people, ...(start.encounterTarget ? [start.encounterTarget] : [])]
      : engine.targets, query, experience ? '眼前的人' : '游戏的人和东西')
  const facing = view => command === 'find' && view.encounterTarget?.id === target.id
  if (facing(start)) return { state, steps, displayed, target, elapsed: 0, reason: '已面对目标', lines: [`已在「${target.name}」面前，当前就是这场遭遇。走了 0 步，过了 0 拍。`] }
  const destination = () => command === 'go' ? target.id : engine.locate(state, target.id)
  const visited = new Set(displayed)
  const lines = []
  let walked = 0
  let stop = ''

  const pursued = new Set()
  while (destination() !== engine.view(state).location) {
    const before = engine.view(state)
    const goal = destination()
    const path = goal ? route(engine, before.location, goal, allowed) : null
    const edge = path?.[0]
    const key = `${before.location} → ${goal}`
    if (pursued.has(key)) { stop = '目标在移动，请从当前场景继续'; break }
    pursued.add(key)
    const walk = engine.walkMenu(state)
    const choice = engine.choices(walk.state).choices.find(option => option.direction === edge?.dir && option.direction)
    const ready = edge && engine.exitReady(state, edge.dir)
    let nextPath = choice ? [...walk.path, choice] : null
    let length = path?.length ?? Infinity
    for (const actionPath of engine.travelPaths(state)) {
      for (const to of actionPath.at(-1).destinations) {
        if (!goal || (allowed && !allowed.has(to))) continue
        const tail = route(engine, to, goal, allowed)
        if (tail && (tail.length + 1 < length || (tail.length + 1 === length && !ready))) {
          nextPath = actionPath
          length = tail.length + 1
        }
      }
    }
    if (!nextPath) {
      if (!walked) throw new Error(`没有找到去「${target.name}」的路线，请检查地点或手动通过关口`)
      stop = '目标位置变了，暂时找不到路线'
      break
    }
    const option = actionSpec(nextPath)
    const result = execute(engine, state, option)
    // 玩家可以决定是否进行自己的判定。NPC 的自动判定随行动结算。
    if (result.unverifiedDice || result.rolls.some(roll => roll.player)) {
      next = option
      stop = result.unverifiedDice ? '下一步有未核实的判定' : '下一步需要掷骰'
      break
    }
    const after = engine.view(result.state)
    steps.push({ option, result })
    state = result.state
    walked++
    const feedback = [...result.actionPrefixes, result.text].filter(Boolean).join('\n')
    if (before.location === after.location) lines.push(feedback || '原地停下。')
    else if (!visited.has(after.location)) {
      const direct = choice && nextPath.at(-1) === choice && after.location === edge.id
      lines.push(direct ? feedback : [feedback, after.description].filter(Boolean).join('\n'))
      visited.add(after.location)
    } else {
      // 到访清单和描写由引擎拼接，只有回合反馈拥有独立的结构化边界。
      const extra = result.travelLines ? [...result.actionPrefixes, ...result.travelLines]
        : feedback ? [`完整反馈 · ${feedback}`] : []
      lines.push([`经过${after.place}。`, ...extra].join(' ').replace(/\s*\r?\n\s*/g, ' '))
    }
    const reasons = [
      !result.advanced && before.location === after.location && '被拦住',
      after.encounter && '进入遭遇',
      result.voice && '有人开口',
      !result.voice && result.unknownVoice && '有未标注的角色反馈，请查看原文',
      result.rolls.length > 0 && (result.rolls.some(roll => roll.inferred) ? '有未核实分档的判定' : '角色完成判定'),
      before.stage !== after.stage && '主线阶段变化',
      before.health !== after.health && '生命变化',
      result.faintedNow && '昏倒',
      nextPath.at(-1).direction && after.location !== edge?.id && after.location !== before.location && '位置偏离计划',
    ].filter(Boolean)
    if (reasons.length) { stop = reasons.join('、'); break }
  }
  const elapsed = engine.view(state).time - start.time
  if (facing(engine.view(state))) lines.push(`已在「${target.name}」面前。`)
  const holder = command === 'find' && destination() === engine.view(state).location && engine.itemHolder(state, target.id)
  if (holder) lines.push(`「${target.name}」在「${holder.name}」${holder.person ? '手上' : '里面'}。`)
  lines.push(`${stop ? `停下（${stop}）` : holder ? '已找到物品所在处' : `已到「${target.name}」`}。走了 ${walked} 步，过了 ${elapsed} 拍。`)
  return { state, steps, next, displayed: [...visited], target, elapsed, reason: stop, lines }
}
