/*
 * 无会话的公开路线批处理、比较和引用查询。
 */
import { contentAccess, effectWrite, matchesAccess } from '../../content/model.mjs'
import { readStart } from '../lib/starts.mjs'
import { feedbackLines } from '../lib/speech.mjs'
import { branchMaterial, buildSituationGraph, graphRoute, matchesConditions, replayEvidence, sceneEvidence } from './graph.mjs'
import { choose, expand, openPosition, replayStart, walk } from './routes.mjs'

export function routeFrom(world, input) {
  if (!input || typeof input !== 'object') throw new Error('路线须是 JSON 对象')
  const entry = input.startId === undefined ? { seed: input.seed ?? 1, actions: [] } : readStart(world, input.startId)
  if (!Number.isInteger(entry.seed) || entry.seed < 1 || entry.seed > 0xffffffff || (input.actions !== undefined && !Array.isArray(input.actions)))
    throw new Error('路线需要有效 seed 或 startId，actions 须为数组')
  const actions = [...entry.actions, ...input.actions ?? []].map(action => typeof action === 'string' ? { choice: action } : action)
  if (actions.some(action => !action || typeof action.choice !== 'string' ||
      ['outcome', 'actualOutcome'].some(key => action[key] !== undefined && typeof action[key] !== 'string')))
    throw new Error('每个动作需要公开 choice，可附 outcome 或 actualOutcome')
  return { seed: entry.seed, actions }
}

export const verifyRoute = (api, input) => replayEvidence(api, { route: routeFrom(api.root, input) })

export async function verifyObservation(api, input, items) {
  const route = routeFrom(api.root, input.route ?? input)
  const action = input.action
  if (!route.actions.length && !action && !input.arrival) throw new Error('证据走法至少要有一个实际动作')
  if (!action) return replayEvidence(api, { route }, items)
  const probe = async () => {
    const { position, actions } = await replayStart(api, '故障前的走法', route)
    const option = position.menu.choices.find(row => row.id === action.choice && !row.disabled)
    const before = sceneEvidence(position, undefined, undefined, items)
    const path = graphRoute(route.seed, actions)
    if (!option || action.outcome !== undefined && !option.outcomes?.some(row => row.id === action.outcome)) {
      const message = `故障前现场没有可执行的动作 ${action.choice}`
      if (!input.arrival) throw new Error(message)
      return { ...before, beforeSite: before.siteId, route: path, action, actionUnavailable: message,
        text: feedbackLines(position.record), choices: position.menu.choices }
    }
    try {
      const after = await choose(api, position, option, action.outcome)
      return { ...sceneEvidence(after, position, option, items), before: before.mainId, beforeSite: before.siteId,
        route: path, action, text: feedbackLines(after.record), choices: after.menu.choices }
    } catch (error) {
      return { ...before, before: before.mainId, beforeSite: before.siteId, route: path, action, fault: error.message,
        text: feedbackLines(position.record), choices: position.menu.choices }
    }
  }
  const first = await probe()
  if (!first.fault) return first
  const second = await probe()
  if (first.fault !== second.fault || first.before !== second.before) {
    if (!input.arrival) throw new Error('动作故障未能重复，不能作为可复现硬伤')
    return { ...second, transientFault: first.fault }
  }
  return first
}
export const unknownReads = content => {
  const unknown = []
  for (const row of branchMaterial(content).items) {
    contentAccess(row.data, key => unknown.push({ id: row.key, file: row.data.file, condition: key.custom }))
  }
  return unknown
}
const scene = ({ menu, record, audit }) => ({
  text: feedbackLines(record), menu: menu.audit?.menu, position: menu.position, choices: menu.choices,
  changes: record?.changes ?? [], effects: audit?.changes ?? [],
})
const count = (value, fallback, cap) => {
  const parsed = value ?? fallback
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > cap) throw new Error(`上限需为 1 至 ${cap} 的整数`)
  return parsed
}

export async function walkSegment(api, input) {
  const route = routeFrom(api.root, input)
  const screens = []
  const start = await openPosition(api, route.seed)
  screens.push(scene(start))
  const done = await walk(api, start, route.actions, '批量路线', async (before, option, outcome) => {
    const after = await choose(api, before, option, outcome)
    screens.push({ choice: option.id, outcome: after.record.outcome, ...scene(after) })
    return after
  })
  return { route: graphRoute(route.seed, done.actions), screens }
}

function scopeAllows(scope, position, option) {
  return !scope || option.kind !== 'pick' ||
    scope.items.some(row => row.key === `${position.menu.audit?.menu}/${option.id}`)
}

export async function expandSegment(api, input) {
  const route = routeFrom(api.root, input)
  const { position } = await replayStart(api, '展开', route)
  const depth = count(input.depth, 2, 12), limit = count(input.limit, 80, 1000)
  const scope = input.block && branchMaterial(await api.content(), input.block)
  const rows = [{ path: [], screen: scene(position) }]
  const queue = [{ at: position, path: [] }]
  let omitted = 0
  for (const { at, path } of queue) {
    if (path.length >= depth) continue
    for (const option of at.menu.choices.filter(row => !row.disabled && scopeAllows(scope, at, row))) {
      for (const outcome of [undefined, ...option.outcomes?.map(row => row.id) ?? []]) {
        if (rows.length - 1 >= limit) { omitted++; continue }
        const nextPath = [...path, { choice: option.id, ...(outcome === undefined ? {} : { outcome }) }]
        try {
          const next = await choose(api, at, option, outcome)
          rows.push({ path: nextPath, screen: scene(next), actualOutcome: next.record.outcome })
          queue.push({ at: next, path: nextPath })
        } catch (error) { rows.push({ path: nextPath, error: error.message }) }
      }
    }
  }
  const depthLimited = queue.some(({ at, path }) => path.length >= depth &&
    at.menu.choices.some(row => !row.disabled && scopeAllows(scope, at, row)))
  return { route, depth, rows, omitted, depthLimited, block: input.block }
}

export async function findRoutes(api, input) {
  const route = routeFrom(api.root, input)
  const run = await replayStart(api, '找路', route)
  const content = await api.content()
  const scope = input.block && branchMaterial(content, input.block)
  const closure = (content.blocks ?? []).flatMap(row => row.closures ?? []).find(row => row.id === input.ending)
  const limit = count(input.limit, 3, 30)
  const choiceMatches = (choice, menu) => input.choice === choice.id ||
    (menu && input.choice === `${menu}/${choice.id}`)
  if (!input.ending && !input.choice && input.conditions === undefined) throw new Error('目标须填 ending、choice 或 conditions')
  const graph = await buildSituationGraph(api, run.position, { seed: route.seed, prefix: run.actions, scope, content,
    maxStates: count(input.states, 160, 2000), maxMoves: count(input.moves, 720, 8000), witnessPerState: limit })
  const matches = graph.samples.filter(row =>
    (!input.ending || row.position?.ending?.id === input.ending || (closure && matchesConditions({ fact: closure.fact }, row.view, row.custom))) &&
    (!input.choice || graph.nodes.find(node => node.id === row.id)?.choices.some(choice =>
      !choice.disabled && (choice.id === input.choice || row.contentIds?.includes(input.choice) && input.choice.endsWith('/' + choice.id)))) &&
    (input.conditions === undefined || matchesConditions(input.conditions, row.view, row.custom)))
  const unique = [...new Map(matches.map(row => [JSON.stringify(row.route), row])).values()]
  const routes = []
  for (const row of unique) {
    if (routes.length === limit) break
    try {
      const witness = await replayEvidence(api, row)
      if (input.choice && !witness.choices.some(choice => !choice.disabled && choiceMatches(choice, witness.menu))) continue
      routes.push({ ...witness, ...(input.choice && { choiceStatus: '当前可执行；这条证据核对可选性' }) })
    } catch { /* A stale witness cannot support reachability. */ }
  }
  // An opaque public state can have hidden values after a graph merge. Without
  // a world-provided equivalence proof even an exhausted abstract graph cannot prove absence.
  const incomplete = Boolean(graph.omitted.length || graph.excluded || !routes.length ||
    unknownReads(content).length || input.conditions !== undefined && graph.samples.some(row => !row.view))
  return { status: routes.length ? '找到' : incomplete ? '未证实' : '到不了', routes,
    differences: routes.slice(1).map(row => row.route.actions.flatMap((action, index) =>
      JSON.stringify(action) === JSON.stringify(routes[0].route.actions[index]) ? [] : [{ index, action }])),
    omitted: Math.max(0, unique.length - limit), incomplete }
}

export function references(content, key) {
  if (typeof key !== 'string' || !key.trim()) throw new Error('请给出记号、物品、人物或内容编号')
  const hit = value => value === key || value.endsWith(':' + key) || matchesAccess(value, key) || value.includes('(' + key + ')')
  const rows = branchMaterial(content).items.filter(item => item.kind !== 'menu').flatMap(row => {
    const access = contentAccess(row.data)
    const writes = access.writes.filter(hit), reads = access.reads.filter(hit)
    if (!(writes.length || reads.length || hit(row.key) || row.data.who === key || row.data.character === key)) return []
    return [{ id: row.key, file: row.data.file, label: row.data.label, writes, reads }]
  })
  return rows
}

export async function compareRoutes(api, input) {
  const content = await api.content()
  const cases = []
  if (Array.isArray(input.routes)) {
    for (const entry of input.routes) cases.push({ label: entry.label ?? `路线 ${cases.length + 1}`, ...(await walkSegment(api, entry)) })
  } else {
    if (!Array.isArray(input.choices) || input.choices.length < 2) throw new Error('请提供至少两个 choices 或 routes')
    const path = routeFrom(api.root, input)
    const { position } = await replayStart(api, '对比', path)
    for (const request of input.choices) {
      const action = typeof request === 'string' ? { choice: request } : request
      const option = position.menu.choices.find(row => row.id === action.choice)
      if (!option || option.disabled) {
        cases.push({ label: action.choice, unavailable: option?.reason ?? '当前没有这项选择' })
        continue
      }
      if (action.outcome !== undefined) {
        const after = await choose(api, position, option, action.outcome)
        cases.push({ label: option.label, visibleId: option.id, outcome: after.record.outcome, forced: true, screens: [scene(after)] })
      }
      else for (const result of await expand(api, position, option)) {
        cases.push({ label: option.label, visibleId: option.id, outcome: result.position.record.outcome,
          forced: result.outcome !== undefined, screens: [scene(result.position)] })
      }
    }
  }
  const limit = count(input.limit, 24, 200)
  return { cases: cases.slice(0, limit).map(row => {
    const writes = [...new Set(row.screens?.flatMap(step => step.effects.map(effectWrite)) ?? [])]
    return { label: row.label, id: row.visibleId, outcome: row.outcome, forced: row.forced, unavailable: row.unavailable, writes,
      readLater: writes.map(key => ({ key, readers: references(content, key).filter(item => item.reads.length)
        .map(item => ({ id: item.id, file: item.file })) })),
      next: row.screens?.at(-1) }
  }), omitted: Math.max(0, cases.length - limit) }
}
