/*
 * 从公开接口广度展开局面，保存可重放的路线、边和可证实的问题。
 */
import { createHash } from 'node:crypto'
import { feedbackLines } from '../lib/speech.mjs'
import { applyEffects, conditionReads, contentAccess, effectWrite, matchesAccess, testCondition } from '../../content/model.mjs'
import { choose, replayStart, routeActions } from './routes.mjs'
import { ChoiceRefused } from './public.mjs'

const hash = value => createHash('sha256').update(JSON.stringify(value, (_key, row) =>
  row && typeof row === 'object' && !Array.isArray(row) ? Object.fromEntries(Object.entries(row).sort(([a], [b]) => a.localeCompare(b))) : row))
  .digest('hex').slice(0, 16)
const clip = (value, max = 2000) => value.length > max ? value.slice(0, max) + '…（文字已截短）' : value
export function graphId(position) {
  const { menu } = position
  return 'p-' + hash([menu.mode, menu.audit?.menu, menu.position?.stage?.id, menu.position?.ending?.id,
    menu.choices.map(({ id, kind, disabled, outcomes }) => [id, kind, !!disabled, outcomes?.map(row => row.id)])])
}
export const situationId = (position, id = graphId(position)) =>
  hash([id, position.menu.audit?.view, position.menu.audit?.custom])
export const graphRoute = (seed, rows) => ({ seed, actions: routeActions(rows).map((action, index) =>
  rows[index].record?.outcome === undefined || action.outcome !== undefined ? action
    : { ...action, actualOutcome: rows[index].record.outcome }) })
export function sceneEvidence(position, before, option, items = []) {
  const { menu } = position
  const previous = before?.menu.audit?.menu
  const current = menu.audit?.menu
  const action = previous && option?.kind === 'pick' ? `${previous}/${option.id}` : undefined
  const id = graphId(position)
  const view = menu.audit?.view ?? {}
  const conditions = items.filter(row => row.kind === 'option' && current && row.key.startsWith(current + '/'))
    .flatMap(row => [row.data.shown_when, row.data.needs].filter(rule => rule !== undefined))
  const customOf = row => Array.isArray(row) ? row.flatMap(customOf)
    : typeof row?.custom === 'string' ? [row.custom] : row ? customOf(row.and ?? row.or ?? row.not) : []
  const custom = Object.fromEntries([...new Set(customOf(conditions))].map(key => [key, menu.audit?.custom?.[key]]))
  const related = [...new Set(conditionReads(conditions))].sort()
  const relevant = related.map(key => {
    const colon = key.indexOf(':')
    const kind = key.slice(0, colon), name = key.slice(colon + 1)
    const field = { fact: 'facts', holder: 'holders', place: 'places', number: 'numbers', name: 'knownNames', thing: 'knownThings', memory: 'memory' }[kind]
    const values = view[field]
    return [key, Array.isArray(values) ? values.filter(value => typeof value === 'string' && matchesAccess(name, value))
      : Object.entries(values ?? {}).filter(([value]) => matchesAccess(name, value))]
  })
  const siteId = hash([menu.mode, current ?? id, view.places?.player, menu.position?.stage?.id])
  return { id, siteId, stateId: situationId(position), mainId: hash([id, view.places?.player, relevant, custom]), action,
    contentIds: [...new Set([...(current ? menu.choices.filter(row => row.kind === 'pick').map(row => `${current}/${row.id}`) : []),
      action, ...Array.isArray(position.audit?.contentIds) ? position.audit.contentIds : [],
      ...Array.isArray(menu.audit?.contentIds) ? menu.audit.contentIds : []].filter(value => typeof value === 'string'))] }
}
export async function replayEvidence(api, witness, items) {
  let before, option
  const run = await replayStart(api, '核实现场', witness.route, (position, choice, want) => {
    before = position
    option = choice
    return choose(api, position, choice, want)
  })
  const evidence = sceneEvidence(run.position, before, option, items)
  if (witness.stateId && witness.stateId !== evidence.stateId) throw new Error('原现场已失效：菜单或条件状态不同')
  return { ...evidence, route: graphRoute(witness.route.seed, run.actions), text: feedbackLines(run.position.record),
    choices: run.position.menu.choices, menu: run.position.menu.audit?.menu, position: run.position.menu.position, view: run.position.menu.audit?.view,
    applied: run.position.audit?.changes }
}
const callbacks = values => Object.fromEntries(Object.entries(values ?? {}).filter(([, value]) => typeof value === 'boolean')
  .map(([id, value]) => [id, () => value]))
export function matchesConditions(conditions, view, custom) {
  conditionReads(conditions)
  const known = callbacks(custom)
  const missing = row => Array.isArray(row) ? row.some(missing) : row &&
    (row.custom !== undefined ? !Object.hasOwn(known, row.custom) : missing(row.and ?? row.or ?? row.not))
  return !!view && !missing(conditions) && testCondition(conditions, view, known)
}

function contentGraph(content) {
  const items = []
  const names = new Map((content.names ?? []).map(row => [row.id, row.label]))
  const caption = id => names.has(id) ? `${names.get(id)}（${id}）` : id
  const add = (kind, key, group, owner, data) => items.push({ kind, key, group, block: owner, data })
  const menus = (menu, parent) => {
    const { options, ...data } = menu
    const owner = menu.block ?? parent?.block
    const suffix = menu.id.replace(/^menu:/, '')
    const subject = menu.who ?? menu.target ?? ['char:', 'item:', 'loc:'].map(kind => kind + suffix).find(id => names.has(id))
    const group = (subject && caption(subject)) ?? parent?.group ?? menu.label ?? menu.id
    add('menu', menu.id, group, owner, data)
    for (const { options: children, ...option } of options ?? []) {
      add('option', `${menu.id}/${option.id}`, group, option.block ?? owner, { ...option, file: option.file ?? menu.file ?? parent?.file })
      if (children && option.menu) menus({ id: option.menu, options: children, block: option.block ?? owner }, { group, block: owner, file: option.file ?? menu.file })
    }
  }
  for (const menu of content.menus ?? []) menus(menu)
  for (const rule of content.rules ?? []) add('rule', rule.id, caption(rule.who ?? rule.block ?? '规则'), rule.block, rule)
  for (const event of content.events ?? []) add('event', event.id, caption(event.character ?? event.block ?? '定时事件'), event.block, event)
  const access = new Map(items.map(item => [item, contentAccess(item.data)]))
  const owners = new Map()
  for (const item of items) if (item.block) for (const key of [...access.get(item).reads, ...access.get(item).writes]) {
    if (!owners.has(key)) owners.set(key, new Set())
    owners.get(key).add(item.block)
  }
  const common = new Set([...owners].filter(([, blocks]) => blocks.size >= 3).map(([key]) => key))
  const matches = (a, b) => matchesAccess(a, b) || matchesAccess(b, a)
  const wires = (a, b) => access.get(a).reads.flatMap(read => access.get(b).writes.filter(write => matches(read, write)))
  const connects = (a, b) => wires(a, b).length > 0 || wires(b, a).length > 0
  return { items, access, common, connects, wires }
}

export function branchMaterial(content, block, outlines = [], walked = []) {
  const { items, access, common, connects } = contentGraph(content)
  const own = items.filter(item => item.block === block)
  const linked = new Set(outlines.flatMap(row => row.id === block ? (row.links ?? []).map(link => link.to)
    : (row.links ?? []).some(link => link.to === block) ? [row.id] : []))
  const direct = items.filter(item => !own.includes(item) && (linked.has(item.block) || walked.includes(item.key) || own.some(row => connects(row, item))))
  const directBlocks = new Set(direct.map(item => item.block).filter(Boolean))
  const neighbours = items.filter(item => directBlocks.has(item.block))
  const secondBlocks = new Set(items.filter(item => item.block && item.block !== block && !directBlocks.has(item.block) &&
    neighbours.some(row => connects(row, item))).map(item => item.block))
  const summaries = [...secondBlocks].map(id => {
    const row = outlines.find(outline => outline.id === id)
    return row ? { id, title: row.title, bones: row.bones } : { id, missing: '缺大纲骨架' }
  })
  const selected = block ? items.filter(item => own.includes(item) || direct.includes(item) ||
    (item.kind === 'menu' && [...own, ...direct].some(row => row.key.startsWith(item.key + '/')))) : items
  const keys = selected.flatMap(item => access.get(item).reads)
  const initial = (content.initial ?? []).filter(key => !block || keys.some(read => matchesAccess(read, key)))
  return { items: selected, initial, ...(block && { scope: { own: block, direct: [...directBlocks], summaries, common: [...common],
    links: outlines.filter(row => row.id === block || directBlocks.has(row.id)).map(({ id, links }) => ({ id, links })), threshold: 3 } }) }
}

export function reviewMaterials(content, outlines, story, pending, groupLimit) {
  const { items, common, wires } = contentGraph(content)
  const byBlock = new Map()
  for (const item of items.filter(row => row.block)) {
    if (!byBlock.has(item.block)) byBlock.set(item.block, [])
    byBlock.get(item.block).push(item)
  }
  const summary = new Map(outlines.map(({ id, owner, title, bones, links }) => [id, { id, owner, title, bones, links }]))
  const ids = [...new Set([...summary.keys(), ...byBlock.keys()])].sort()
  const edges = ids.flatMap((a, index) => ids.slice(index + 1).flatMap(b => {
    const fromA = new Set(), fromB = new Set()
    let weight = 0
    for (const left of byBlock.get(a) ?? []) for (const right of byBlock.get(b) ?? []) {
      const keysA = wires(right, left)
      const keysB = wires(left, right)
      if (keysA.length || keysB.length) weight += [...keysA, ...keysB].some(key => !common.has(key)) ? 1 : 0.1
      keysA.forEach(key => fromA.add(key))
      keysB.forEach(key => fromB.add(key))
    }
    weight += Number((summary.get(a)?.links ?? []).some(link => link.to === b))
      + Number((summary.get(b)?.links ?? []).some(link => link.to === a))
    return weight ? [{ a, b, weight, aWrites: [...fromA].sort(), bWrites: [...fromB].sort() }] : []
  }))
  const groups = ids.map(id => [id])
  while (groups.length > 1) {
    const best = groups.flatMap((a, index) => groups.slice(index + 1).map(b => ({
      a, b, weight: edges.filter(edge => (a.includes(edge.a) && b.includes(edge.b)) ||
        (a.includes(edge.b) && b.includes(edge.a))).reduce((sum, edge) => sum + edge.weight, 0),
    }))).sort((a, b) => b.weight - a.weight || (a.a.length + a.b.length) - (b.a.length + b.b.length))[0]
    if (groups.length <= groupLimit && best.weight < 3) break
    best.a.push(...best.b)
    groups.splice(groups.indexOf(best.b), 1)
  }
  const bones = id => summary.get(id) ?? { id, missing: '缺大纲骨架' }
  const mainIds = new Set((content.blocks ?? []).filter(block => block.main === true || ['main', 'stage', 'ending'].includes(block.kind)).map(block => block.id))
  for (const row of [...story?.stages ?? [], ...story?.endings ?? []]) {
    for (const id of [row.id, row.block, ...(row.blocks ?? [])].filter(Boolean)) mainIds.add(id)
  }
  const main = items.filter(item => mainIds.has(item.block) || mainIds.has(item.key) || /^(?:main|stage|ending)(?::|$)/.test(item.block ?? '') ||
    [item.data.stage, item.data.ending].some(id => typeof id === 'string' && mainIds.has(id)) ||
    contentAccess(item.data).writes.some(key => key === 'stage' || key === 'ending' || /^(?:stage|ending):/.test(key)))
  const includeMenus = selected => items.filter(item => selected.includes(item) ||
    (item.kind === 'menu' && selected.some(row => row.key.startsWith(item.key + '/'))))
  const assigned = new Set(groups.flat())
  const shared = { initial: content.initial ?? [] }
  const materials = [{
    ...shared, title: '全局审读', story, main: content.main, items: includeMenus(main),
    scope: { full: [...new Set(main.map(row => row.block).filter(Boolean))], summaries: ids.map(bones), edges, common: [...common], threshold: 3 },
    pending: pending.filter(row => !assigned.has(row.block)),
  }, ...groups.map((group, index) => {
    const neighbors = new Set(edges.flatMap(({ a, b }) => group.includes(a) && !group.includes(b) ? [b]
      : group.includes(b) && !group.includes(a) ? [a] : []))
    return { ...shared, title: `分组审读 ${index + 1}`, items: includeMenus(items.filter(row => group.includes(row.block))),
      scope: { full: group, summaries: [...new Set([...group, ...neighbors])].map(bones), edges: edges.filter(({ a, b }) => group.includes(a) || group.includes(b)) },
      pending: pending.filter(row => group.includes(row.block)),
    }
  })]
  return { materials, items }
}

export async function buildSituationGraph(api, opening, { seed, prefix = [], closures = [], main = [], mainStates = [], content, scope, navigation = [],
  seeds = [], maxStates = 160, maxMoves = 720, stopAtClosures = true, deadline = Infinity, witnessPerState = 1 } = {}) {
  const displays = new Map(), states = new Map(), queue = []
  const omitted = new Map(), locks = new Map()
  const mismatches = new Map()
  const allowed = scope && new Set(scope.items.filter(row => row.kind === 'option').map(row => row.key))
  const menusInScope = allowed && new Set(scope.items.filter(row => row.kind === 'menu').map(row => row.key))
  const excluded = new Set()
  const declarations = new Map()
  const addMenu = ({ id, options }) => {
    declarations.set(id, options ?? [])
    for (const option of options ?? []) if (option.menu && option.options) addMenu({ id: option.menu, options: option.options })
  }
  for (const menu of content?.menus ?? []) addMenu(menu)
  const mismatch = (state, contentId, text) => {
    const key = JSON.stringify([contentId, text])
    if (!mismatches.has(key)) mismatches.set(key, { scene: state.id, stateId: state.stateId, route: state.route, contentId, text,
      ...(state.repeated && { repeated: true }), ...(state.position && { choices: hash(state.position.menu.choices) }),
      ...(state.applied !== undefined && { applied: hash(state.applied) }) })
  }
  function inspect(state) {
    const { menu } = state.position
    if (!content || menu.mode !== 'menu') return
    const options = declarations.get(menu.audit?.menu)
    const view = menu.audit?.view
    if (!options || !view) return
    const actual = new Map(menu.choices.filter(row => row.kind === 'pick').map(row => [row.id, row]))
    for (const row of options) {
      const id = `${menu.audit.menu}/${row.id}`
      const shown = row.shown_when === undefined || matchesConditions(row.shown_when, view, menu.audit.custom)
      const enabled = row.needs === undefined || matchesConditions(row.needs, view, menu.audit.custom)
      const observed = actual.get(row.id)
      if (!observed && (!allowed || allowed.has(id))) {
        const locked = locks.get(id) ?? { contentId: id, choice: row.id, label: row.label ?? row.id, enabled: false, scenes: [] }
        if (!locked.scenes.includes(state.id)) locked.scenes.push(state.id)
        locks.set(id, locked)
      }
      if ((!shown && observed) || (shown && !observed) || (shown && observed && !!observed.disabled === enabled))
        mismatch(state, id, '公开菜单的显示或可选性与条件不符')
      if (observed && typeof row.label === 'string' && observed.label !== row.label)
        mismatch(state, id, '公开菜单的选项文字与登记不同')
      actual.delete(row.id)
    }
    for (const id of actual.keys()) mismatch(state, `${menu.audit.menu}/${id}`, '实际选项未在公开菜单登记')
  }
  let arrivals = 0, moves = 0
  let stateLimit = maxStates, moveLimit = maxMoves
  const deferred = new Map()
  const goalKeys = new Set(closures.map(row => effectWrite({ now: row.fact })))
  const witnessedGoals = new Set()
  const targets = new Map()
  for (const item of scope?.items ?? []) if (item.kind === 'option') {
    const access = contentAccess(item.data)
    targets.set(item.key, { goals: access.writes.filter(key => goalKeys.has(key)), weight: access.reads.length ? 4 : access.writes.length ? 2 : 0 })
  }
  const omit = (id, reason, action) => {
    const key = JSON.stringify([id, reason])
    const row = omitted.get(key) ?? { id, reason, count: 0, examples: [] }
    row.count++
    if (action && row.examples.length < 4) row.examples.push(action)
    omitted.set(key, row)
  }
  const witnesses = []
  const witnessCounts = new Map()
  function add(position, route, before, option, seeded = false) {
    arrivals++
    const evidence = sceneEvidence(position, before, option, scope?.items)
    const { id, stateId } = evidence
    const key = position.menu.audit?.view ? stateId : hash([stateId, position.state])
    const extra = (witnessCounts.get(key) ?? 0) + 1
    if (seeded || states.has(key) && extra < witnessPerState) {
      witnesses.push({ ...evidence, route, position: position.menu.position, view: position.menu.audit?.view, custom: position.menu.audit?.custom })
      witnessCounts.set(key, extra)
    }
    if (states.has(key)) return states.get(key)
    if (states.size >= stateLimit && !seeded) {
      if (scope && !deferred.has(key) && deferred.size < maxStates)
        deferred.set(key, { position, route, before, option })
      return
    }
    const { menu, record } = position
    if (before && option?.kind === 'pick') {
      const applied = Array.isArray(position.audit?.changes) ? position.audit.changes : []
      for (const { fact } of closures) {
        const key = effectWrite({ now: fact })
        if (testCondition({ fact }, menu.audit?.view ?? {}) && !testCondition({ fact }, before.menu.audit?.view ?? {}) &&
            applied.some(effect => typeof effect?.now === 'string' && effect.now.trim() &&
              !/^\s*not\s/.test(effect.now) && effectWrite({ now: effect.now }) === key))
          witnessedGoals.add(key)
      }
    }
    const closing = !!menu.position?.ending || closures.some(({ fact }) => testCondition({ fact }, menu.audit?.view ?? {}))
    if (!displays.has(id)) displays.set(id, { ...evidence, route, mode: menu.mode, position: menu.position, menu: menu.audit?.menu,
      place: menu.audit?.view?.places?.player,
      text: feedbackLines(record).map(line => clip(line)), choices: menu.choices, closing, results: [] })
    else displays.get(id).closing ||= closing
    const state = { ...evidence, position, route, closing, next: new Set(), incomplete: false, attempted: new Set() }
    states.set(key, state)
    queue.push(state)
    inspect(state)
    for (const choice of menu.choices.filter(row => row.kind === 'pick')) {
      const contentId = menu.audit?.menu ? `${menu.audit.menu}/${choice.id}` : choice.id
      if (allowed && !allowed.has(contentId)) continue
      const row = locks.get(contentId) ?? { contentId, choice: choice.id, label: choice.label, enabled: false, scenes: [] }
      row.enabled ||= !choice.disabled
      if (choice.disabled && !row.scenes.includes(id)) row.scenes.push(id)
      locks.set(contentId, row)
    }
    return state
  }
  const root = add(opening, graphRoute(seed, prefix))
  const seedFailures = []
  for (const route of seeds) {
    if (Date.now() >= deadline) { seedFailures.push({ route, reason: '种子重放时间上限' }); continue }
    try {
      const actions = []
      await replayStart(api, '探索种子', route, async (before, choice, want) => {
        if (Date.now() >= deadline) throw new Error('种子重放时间上限')
        const next = await choose(api, before, choice, want)
        actions.push({ choice: choice.id, ...(want !== undefined && { outcome: want }),
          ...(next.record.outcome !== undefined && { actualOutcome: next.record.outcome }) })
        add(next, { seed: route.seed, actions: [...actions] }, before, choice, true)
        return next
      })
    } catch (error) { seedFailures.push({ route, reason: error.message }) }
  }
  // Prefer fronts that offer untested branch choices or a recorded closing condition.
  const actionPriority = (position, option) => {
    const target = targets.get(`${position.menu.audit?.menu}/${option.id}`)
    return target?.goals.some(key => !witnessedGoals.has(key)) ? 12 : target?.weight ?? 0
  }
  const priority = state => Math.max(0, ...state.position.menu.choices.filter(row => !row.disabled).map(row => actionPriority(state.position, row)))
  queue.sort((a, b) => priority(b) - priority(a))
  async function expandState(state) {
    if (state.position.menu.position?.ending || (stopAtClosures && state.closing)) return
    const node = displays.get(state.id)
    for (const option of state.position.menu.choices.filter(row => !row.disabled)
      .sort((a, b) => actionPriority(state.position, b) - actionPriority(state.position, a))) {
      const declaredMenu = state.position.menu.audit?.menu
      if (allowed && ((option.kind === 'pick' && !allowed.has(`${declaredMenu}/${option.id}`)) ||
        (option.kind === 'go' && !navigation.includes(option.id) && !scope.items.some(row => row.block === option.id.replace(/^go(?:-to)?:/, ''))))) {
        excluded.add(`${state.id}/${option.id}`)
        state.incomplete = true
        continue
      }
      for (const want of [undefined, ...option.outcomes?.map(row => row.id) ?? []]) {
        const action = { choice: option.id, ...(want === undefined ? {} : { outcome: want }) }
        const actionKey = JSON.stringify(action)
        if (state.attempted.has(actionKey)) continue
        if (Date.now() >= deadline) { state.incomplete = true; omit(state.id, '探索时间上限', action); continue }
        if (moves >= moveLimit) { state.incomplete = true; omit(state.id, '转移上限', action); continue }
        state.attempted.add(actionKey)
        moves++
        let next
        try { next = await choose(api, state.position, option, want) }
        catch (error) {
          state.incomplete = true
          const rejected = { ...action, error: clip(String(error.message ?? error)) }
          omit(state.id, '接口未能返回后继', rejected)
          try { if (error instanceof ChoiceRefused) await choose(api, state.position, option, want) }
          catch (again) {
            if (again.message === error.message) mismatch({ ...state, repeated: true },
              `${state.position.menu.audit?.menu ?? 'choices'}/${option.id}`, `重复拒绝动作：${error.message}`)
          }
          if (!node.results.some(row => JSON.stringify(row) === JSON.stringify(rejected))) node.results.push(rejected)
          continue
        }
        if (menusInScope && option.kind === 'open' && !menusInScope.has(next.menu.audit?.menu) && !navigation.includes(option.id)) {
          excluded.add(`${state.id}/${option.id}`)
          state.incomplete = true
          continue
        }
        const route = { seed: state.route.seed, actions: [...state.route.actions, { ...action,
          ...(next.record.outcome !== undefined && { actualOutcome: next.record.outcome }) }] }
        const target = add(next, route, state.position, option)
        const menuId = state.position.menu.audit?.menu
        const declared = declarations.get(menuId)?.find(row => row.id === option.id)
        const effects = [...declared?.changes ?? [], ...declared?.outcomes?.[next.record.outcome]?.changes ?? []]
        const view = state.position.menu.audit?.view
        if (effects.length && view) {
          const withPosition = menu => ({ ...menu.audit?.view, stage: menu.position?.stage?.id, ending: menu.position?.ending?.id })
          const before = withPosition(state.position.menu)
          let actual = withPosition(next.menu)
          if (Array.isArray(next.audit?.changes)) {
            try { actual = applyEffects(next.audit.changes, structuredClone(before)) }
            catch (error) { mismatch({ ...sceneEvidence(next), route, applied: next.audit.changes }, `${menuId}/${option.id}`, `公开直接后果格式有误：${error.message}`) }
          }
          const expected = applyEffects(effects, structuredClone(before))
          const viewField = { holder: 'holders', place: 'places', number: 'numbers', name: 'knownNames', thing: 'knownThings' }
          for (const [access, effect] of new Map(effects.map(effect => [effectWrite(effect), effect]))) {
            const colon = access.indexOf(':')
            const kind = colon < 0 ? access : access.slice(0, colon)
            const id = access.slice(colon + 1)
            const field = viewField[kind]
            const valid = kind === 'fact' && Array.isArray(actual.facts) ? testCondition({ fact: effect.now }, actual)
              : kind === 'stage' || kind === 'ending' ? actual[kind] === effect[kind]
              : field && Object.hasOwn(actual, field) && (
                Array.isArray(actual[field]) ? actual[field].includes(id) === expected[field]?.includes(id)
                  : (actual[field]?.[id] ?? (kind === 'number' ? 0 : undefined)) === expected[field]?.[id])
            if (valid === false) mismatch({ ...sceneEvidence(next), route, applied: next.audit?.changes },
              `${menuId}/${option.id}`, `实际状态与声明后果 ${access} 不符`)
          }
        }
        if (!target) {
          state.incomplete = true
          omit(state.id, '局面上限', action)
        } else state.next.add(target)
        const row = { ...action, actualOutcome: next.record.outcome, to: target?.id ?? null,
          text: feedbackLines(next.record).map(line => clip(line)), changes: next.record.changes.map(change => clip(change)) }
        if (!node.results.some(result => JSON.stringify(result) === JSON.stringify(row))) node.results.push(row)
      }
    }
  }
  for (const state of queue) await expandState(state)
  if (scope && omitted.size && Date.now() < deadline && (deferred.size || moves >= maxMoves)) {
    stateLimit = Math.max(states.size, maxStates) + Math.ceil(maxStates / 2)
    moveLimit = maxMoves + Math.ceil(maxMoves / 2)
    for (const row of [...deferred.values()].sort((a, b) => priority(b) - priority(a))) {
      if (states.size >= stateLimit || priority(row) <= 0) break
      add(row.position, row.route, row.before, row.option)
    }
    // Newly reached conditional menus and remaining high-value alternatives share the extra allowance.
    queue.sort((a, b) => priority(b) - priority(a))
    for (const state of queue) if (priority(state) > 0) await expandState(state)
  }
  const reachable = new Set(queue.filter(row => row.closing || row.incomplete))
  for (let count = -1; count !== reachable.size;) {
    count = reachable.size
    for (const row of queue) if ([...row.next].some(target => reachable.has(target))) reachable.add(row)
  }
  const grouped = new Map()
  for (const row of queue) {
    const group = grouped.get(row.id) ?? []
    group.push(row)
    grouped.set(row.id, group)
  }
  const nodes = [...displays.values()]
  const confirmed = []
  for (const row of mismatches.values()) {
    if (row.repeated) { confirmed.push(row); continue }
    if (Date.now() >= deadline || !row.stateId) continue
    try {
      const witness = await replayEvidence(api, row)
      if ((!row.choices || row.choices === hash(witness.choices)) && (!row.applied || row.applied === hash(witness.applied ?? null)))
        confirmed.push(row)
    } catch { /* The witness no longer reproduces. */ }
  }
  return { root: root?.id, main: [...new Set(main)], mainStates: [...new Set(mainStates)], arrivals, explored: states.size, merged: nodes.length, moves,
    limits: { maxStates, maxMoves, stateLimit, moveLimit }, omitted: [...omitted.values()], excluded: excluded.size, nodes, seedFailures,
    enabled: [...locks.values()].filter(row => row.enabled).map(row => row.contentId),
    samples: [...witnesses, ...queue.map(({ id, stateId, mainId, contentIds, action, route, position }) => ({ id, stateId, mainId, contentIds, action, route, position: position.menu.position,
      menu: position.menu.audit?.menu, view: position.menu.audit?.view, custom: position.menu.audit?.custom }))],
    issues: {
      cannotClose: [],
      onlyCancel: [],
      alwaysDisabled: [],
      mismatches: confirmed,
    }, coverageHints: { neverSeenEnabled: [...locks.values()].filter(row => !row.enabled).length,
      unverifiedClosures: closures.filter(row => !witnessedGoals.has(effectWrite({ now: row.fact }))).map(row => row.id),
      cannotClose: closures.length ? [...grouped].filter(([, rows]) => rows.every(row => !reachable.has(row))).map(([id]) => id) : [],
      onlyCancel: nodes.filter(node => node.mode === 'menu' && node.choices.some(row => row.kind === 'cancel') &&
        node.choices.every(row => row.kind === 'cancel' || row.disabled)).map(node => node.id) } }
}

export function graphDifference(before, after) {
  if (!before) return undefined
  const index = material => new Map(material.items.map(row => [row.kind + ':' + row.key, row]))
  const old = index(before), now = index(after)
  return {
    added: [...now].filter(([id]) => !old.has(id)).map(([, row]) => row),
    removed: [...old].filter(([id]) => !now.has(id)).map(([, row]) => row),
    changed: [...now].filter(([id, row]) => old.has(id) && JSON.stringify(old.get(id)) !== JSON.stringify(row))
      .map(([id, row]) => ({ before: old.get(id), after: row })),
    ...(JSON.stringify(before.initial) !== JSON.stringify(after.initial) && { initial: { before: before.initial, after: after.initial } }),
  }
}

export function materialText({ items, initial, proof = [], scope, entryValues, title, story, main, pending }) {
  const groups = new Map()
  for (const item of items) groups.set(item.group, [...groups.get(item.group) ?? [], item])
  return [title ?? '支线内容', ...(story ? [`共用设定 ${JSON.stringify(story)}`] : []),
    ...(main ? [`主线段落、阶段与结局全文 ${JSON.stringify(main)}`] : []),
    ...(scope ? [`材料范围 ${JSON.stringify(scope)}`] : []), `初始来源 ${JSON.stringify(initial)}`,
    ...(entryValues ? [`入口实际值 ${JSON.stringify(entryValues)}`] : []), ...[...groups].flatMap(([group, rows]) => [
    `## ${group}`, ...rows.map(({ key, kind, data }) => `${kind} ${key} ${JSON.stringify(data)}`),
  ]), ...(proof.length ? ['作者实走证据中的画面', ...proof.map(row => JSON.stringify(row))] : []),
  ...(pending?.length ? ['支线待修', ...pending.map(row => JSON.stringify(row))] : [])].join('\n')
}

export function graphPages({ graph, material, old = [], difference }) {
  const { nodes, samples, ...overview } = graph
  const route = id => ({ scene: id, route: nodes.find(node => node.id === id)?.route })
  const issues = { ...overview.issues, cannotClose: overview.issues.cannotClose.map(route), onlyCancel: overview.issues.onlyCancel.map(route),
    alwaysDisabled: overview.issues.alwaysDisabled.map(row => ({ ...row, scenes: row.scenes.map(route) })) }
  const omitted = overview.omitted.map(row => ({ ...row, ...route(row.id) }))
  const text = [materialText(material), '机器报告与覆盖', JSON.stringify({ ...overview, omitted, issues }), ...(difference ? ['和上次的内容差异', JSON.stringify(difference)] : []),
    ...(old.length ? ['旧硬伤现在的局面', ...old.map(item => JSON.stringify(item))] : []),
  ].join('\n')
  return textPages(text)
}

export function textPages(text) {
  const pages = []
  for (let index = 0; index < text.length;) {
    const limit = Math.min(index + 12_000, text.length)
    const newline = text.lastIndexOf('\n', limit)
    const end = limit === text.length || newline <= index ? limit : newline + 1
    pages.push(text.slice(index, end))
    index = end
  }
  return pages
}
