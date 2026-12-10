/*
 * 从公开游戏接口开局、执行和重放动作。传输由调用方提供。
 */
export class StartError extends Error {
  exitCode = 4
}

export async function openPosition(api, seed) {
  const { state, ...opening } = api.opening ? await api.opening(seed) : { state: await api.start(seed) }
  const menu = await api.choices(state)
  return { state, menu, ...(Object.keys(opening).length && { record: { changes: [], ...opening, menu } }) }
}

export async function choose(api, position, option, want) {
  const choice = position.menu.choices.find(row => row.id === option.id && (option.kind === undefined || row.kind === option.kind))
  if (!choice || choice.disabled) throw new Error(`路线上的选项已不可选 · ${option.label ?? option.id}（${option.id}）`)
  if (want !== undefined && !choice.outcomes?.some(row => row.id === want)) throw new Error('公开选项没有公布这个判定结果')
  const result = await api.choose(position.state, choice, want)
  const { state, ...answer } = result
  const menu = await api.choices(state)
  return { state, menu, record: { ...answer, menu }, audit: result.audit }
}

export async function expand(api, position, option) {
  const rows = []
  for (const outcome of [undefined, ...option.outcomes ?? []]) {
    rows.push({ outcome, position: await choose(api, position, option, outcome?.id) })
  }
  return rows
}

export async function replayRecorded(api, seed, actions, verify = {}) {
  let position = await openPosition(api, seed)
  verify.open?.(position.menu)
  for (const action of actions) {
    position = await choose(api, position, action.option, action.want)
    verify.action?.(position.record, action)
  }
  return position
}

export async function replayStart(api, id, entry, move = (position, option, want) => choose(api, position, option, want)) {
  let position
  try { position = await openPosition(api, entry.seed) }
  catch (error) { throw new StartError(`起点 ${id} 开局失败：${error.message}`, { cause: error }) }
  return walk(api, position, entry.actions, id, move)
}

export async function walk(api, opening, route, id = '路线', move = (position, option, want) => choose(api, position, option, want)) {
  let position = opening
  const initial = opening.menu
  const actions = []
  for (const [index, action] of route.entries()) {
    const { choice, outcome } = typeof action === 'string' ? { choice: action } : action
    const option = position.menu.choices.find(row => row.id === choice)
    const menu = () => position.menu.choices.map(row => `${row.label}（${row.id}${
      row.outcomes ? `；可指定 ${row.outcomes.map(item => item.id).join('、')}` : ''}）`).join('、') || '无'
    const broken = (reason, cause) => new StartError(`起点 ${id} 第 ${index + 1} / ${route.length} 步：${reason}。当时选项：${menu()}`, { cause })
    if (!option || option.disabled) throw broken(`选项 ${choice} 已不可选${option?.reason ? `（${option.reason}）` : ''}`)
    if (outcome !== undefined && !option.outcomes?.some(row => row.id === outcome)) throw broken(`选项 ${choice} 已不能指定 ${outcome}`)
    let next
    try { next = await move(position, option, outcome, broken) }
    catch (error) { throw error instanceof StartError ? error : broken(error.message, error) }
    if (typeof action === 'object' && action.actualOutcome !== undefined && action.actualOutcome !== next.record.outcome)
      throw broken(`自然或指定判定的实际结果不再是 ${action.actualOutcome}`)
    actions.push({ option, want: outcome, record: next.record })
    position = next
  }
  return { initial, actions, position }
}

export const routeActions = actions => actions.map(({ option, want }) =>
  ({ choice: option.id, ...(want === undefined ? {} : { outcome: want }) }))
