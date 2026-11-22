// 用地图找路，但每一条边都由引擎亲自走。
import { actionSpec, execute } from './actions.mjs'
import { namedMatch } from './adapter.mjs'
import { recordStep, token } from './session.mjs'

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

export function travel(context, command, query) {
  const { engine, session } = context
  const start = engine.view(context.state)
  const experience = session.mode === 'experience'
  const allowed = experience ? new Set(start.visited) : undefined
  const target = command === 'go'
    ? namedMatch(engine.locations.filter(place => !allowed || allowed.has(place.id)), query,
      experience ? '到过的地方' : '地图')
    : namedMatch(experience ? [...start.people, ...(start.encounterTarget ? [start.encounterTarget] : [])]
      : engine.targets, query, experience ? '眼前的人' : '游戏的人和东西')
  const facing = view => command === 'find' && view.encounterTarget?.id === target.id
  if (facing(start)) return `已在「${target.name}」面前，当前就是这场遭遇。走了 0 步，过了 0 拍。`
  const destination = () => command === 'go' ? target.id : engine.locate(context.state, target.id)
  const visited = new Set(session.displayed)
  const lines = []
  let walked = 0
  let stop = ''

  const pursued = new Set()
  while (destination() !== engine.view(context.state).location) {
    const before = engine.view(context.state)
    const goal = destination()
    const path = goal ? route(engine, before.location, goal, allowed) : null
    const edge = path?.[0]
    const key = `${before.location} → ${goal}`
    if (pursued.has(key)) { stop = '目标在移动，请从当前场景继续'; break }
    pursued.add(key)
    const walk = engine.walkMenu(context.state)
    const choice = engine.choices(walk.state).choices.find(option => option.direction === edge?.dir && option.direction)
    const ready = edge && engine.exitReady(context.state, edge.dir)
    let nextPath = choice ? [...walk.path, choice] : null
    let length = path?.length ?? Infinity
    for (const actionPath of engine.travelPaths(context.state)) {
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
    const result = execute(engine, context.state, option)
    // 玩家可以决定是否进行自己的判定。NPC 的自动判定随行动结算。
    if (result.rolls.some(roll => roll.player)) {
      const id = token(session, option)
      lines.push(`  ${id}  ${option.label}`)
      stop = '下一步需要掷骰，请用 do 选择'
      break
    }
    const after = engine.view(result.state)
    recordStep(context, option, result, command)
    walked++
    const feedback = [...result.prefixes, result.text].filter(Boolean).join('\n')
    if (before.location === after.location) lines.push(feedback || '原地停下。')
    else if (!visited.has(after.location)) {
      const direct = choice && nextPath.at(-1) === choice && after.location === edge.id
      lines.push(direct ? feedback : [feedback, after.description].filter(Boolean).join('\n'))
      visited.add(after.location)
    } else {
      // 到访清单和描写由引擎拼接，只有回合反馈拥有独立的结构化边界。
      const extra = result.travelLines ? [...result.prefixes, ...result.travelLines]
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
  session.displayed = [...visited]
  const elapsed = engine.view(context.state).time - start.time
  if (facing(engine.view(context.state))) lines.push(`已在「${target.name}」面前。`)
  lines.push(`${stop ? `停下（${stop}）` : `已到「${target.name}」`}。走了 ${walked} 步，过了 ${elapsed} 拍。`)
  return lines.join('\n')
}
