// 记录共用导航工具走过的每一步，并给下一个选择分配短编号。
import { recordStep, token } from './session.mjs'

export function travel(context, command, query) {
  const { engine, session } = context
  const experience = session.mode === 'experience'
  const allowed = experience ? new Set([...engine.view(context.state).visited, session.initial.location,
    ...session.steps.flatMap(step => [step.from, step.to, ...(step.locations ?? [])])]) : undefined
  const trip = engine[command](context.state, query, { allowed, visibleOnly: experience, displayed: session.displayed })
  for (const { option, result } of trip.steps) recordStep(context, option, result, command)
  session.displayed = trip.displayed
  if (trip.next) {
    const id = token(session, trip.next)
    const last = trip.lines.pop().replace('下一步需要掷骰','下一步需要掷骰，请用 do 选择')
    trip.lines.push(`  ${id}  ${trip.next.label}`, last)
  }
  return trip.lines.join('\n')
}
