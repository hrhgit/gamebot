/*
 * 通过公开接口核对实走收场、沿途菜单变化和阻止预检的错误。
 */
import { conditionReads, contentAccess, effectWrite, matchesAccess, testCondition } from '../../content/model.mjs'
import { StartError, listStarts, readStart, replayStart } from './starts.mjs'
import { branchMaterial, graphRoute, situationId, sceneEvidence } from '../kit/graph.mjs'
import { feedbackLines } from './speech.mjs'
import { readOutlines } from './outlines.mjs'

const sameAction = (entry, proof) => entry.choice === proof.choice &&
  (entry.outcome === undefined || proof.outcome === undefined || entry.outcome === proof.outcome)
const acquired = effect => typeof effect?.now === 'string' && !/^\s*not\s+/.test(effect.now)
const effects = (option, outcome) => [...option?.changes ?? [], ...option?.outcomes?.[outcome]?.changes ?? []]

export function proofEntry(world, startId, proofId) {
  const start = readStart(world, startId)
  const proof = readStart(world, proofId)
  if (proof.seed !== start.seed || proof.actions.length <= start.actions.length ||
      !start.actions.every((action, i) => sameAction(action, proof.actions[i]))) {
    throw new StartError('实走记录须从相同种子和入口接着走到收场')
  }
  return proof
}

export function branchStructure(content, blockId) {
  const branch = content?.blocks?.find(row => row.id === blockId && row.kind === 'branch')
  if (!branch || !Array.isArray(branch.closures) || !branch.closures.length ||
      branch.closures.some(row => typeof row?.id !== 'string' || typeof row.fact !== 'string') ||
      new Set(branch.closures.map(row => row.id)).size !== branch.closures.length ||
      new Set(branch.closures.map(row => row.fact)).size !== branch.closures.length) throw new StartError(`支线 ${blockId} 缺少可核对的收场编号或事实`)
  const menus = new Map()
  function visit(rows, block, menu) {
    for (const option of rows ?? []) {
      const owner = option.block ?? block
      if (owner === blockId) {
        if (!menus.has(menu)) menus.set(menu, new Map())
        menus.get(menu).set(option.id, option)
      }
      if (option.options) visit(option.options, owner, option.menu)
    }
  }
  for (const menu of content.menus ?? []) visit(menu.options, menu.block, menu.id)
  return { branch, menus }
}

const view = position => position.menu.audit?.view ?? {}
const screen = position => position.menu.audit?.menu
const asConditions = option => [option.shown_when, option.needs].filter(condition => condition !== undefined)
const callbacks = position => Object.fromEntries(Object.entries(position.menu.audit?.custom ?? {})
  .filter(([, value]) => typeof value === 'boolean').map(([id, value]) => [id, () => value]))

export function causedClosures(structure, before, choice, after) {
  const option = structure.menus.get(screen(before))?.get(choice.id)
  const declared = effects(option, after.record.outcome).filter(acquired).map(effectWrite)
  const applied = (after.audit?.changes ?? []).filter(acquired).map(effectWrite)
  return structure.branch.closures.filter(({ fact }) => {
    const key = effectWrite({ now: fact })
    return declared.includes(key) && applied.includes(key) &&
      !testCondition({ fact }, view(before)) && testCondition({ fact }, view(after))
  }).map(row => row.id)
}

export async function branchPreflight(api, { startId, proofId, blockId }, follow) {
  const entry = readStart(api.root, startId)
  const proof = proofEntry(api.root, startId, proofId)
  const content = await api.content()
  const structure = branchStructure(content, blockId)
  const outlines = readOutlines(api.root).blocks
  const scoped = branchMaterial(content, blockId, outlines)
  const readByChoice = new Map(scoped.items.filter(row => row.kind === 'option').map(row => [row.key, row.data]))
  const rules = new Map(scoped.items.filter(row => row.kind === 'rule').map(row => [row.key, row.data]))
  const events = new Map(scoped.items.filter(row => row.kind === 'event').map(row => [row.key, row.data]))
  const arrival = await replayStart(api, startId, entry, follow)
  const visited = []
  let closed = [], gates = false, meaningful = false
  const earlier = []
  const replayed = await replayStart(api, proofId, proof, async (before, choice, want, broken) => {
    const next = await follow(before, choice, want, broken)
    const index = visited.length
    visited.push(before)
    if (index < entry.actions.length) {
      if (next.record.outcome !== arrival.actions[index].record.outcome)
        throw new StartError('实走记录和入口的实际判定结果不同')
      if (index + 1 === entry.actions.length && situationId(next) !== situationId(arrival.position))
        throw new StartError(`实走记录 ${proofId} 与入口 ${startId} 的条件状态不同`)
      return next
    }
    closed = causedClosures(structure, before, choice, next)
    const option = structure.menus.get(screen(before))?.get(choice.id)
    const declared = effects(option, next.record.outcome).map(effectWrite)
    const writes = (next.audit?.changes ?? []).map(effectWrite).filter(key => declared.includes(key))
    const selected = readByChoice.get(`${screen(before)}/${choice.id}`)
    const reported = Array.isArray(next.audit?.contentIds) ? next.audit.contentIds : []
    const reactions = [...new Set([...reported, ...selected?.triggers ?? []])].flatMap(id => {
      const row = rules.get(id) ?? events.get(id)
      return row && (reported.includes(id) || testCondition(row.if, view(before), callbacks(before))) ? conditionReads(row.if) : []
    })
    const consumes = [...(selected ? contentAccess(selected).reads : []), ...reactions]
    meaningful ||= earlier.some(change => change.writes.some(key => consumes.some(read => matchesAccess(read, key))))
    if (writes.length) earlier.push({ before, next, writes, choice: choice.id })
    if (earlier.length) {
      gates ||= next.menu.choices.some(candidate => {
        const id = candidate.id
        const row = readByChoice.get(`${screen(next)}/${id}`)
        if (candidate.disabled || !row) return false
        const conditions = asConditions(row)
        const reads = conditionReads(conditions)
        return earlier.some(change => (screen(change.before) !== screen(next) || change.choice !== id) &&
            reads.some(key => change.writes.some(write => matchesAccess(key, write))) &&
            !testCondition(conditions, view(change.before), callbacks(change.before)) &&
            testCondition(conditions, view(change.next), callbacks(change.next))) &&
          testCondition(conditions, view(next), callbacks(next))
      })
      meaningful ||= gates
    }
    return next
  })
  const mainRoute = graphRoute(proof.seed, replayed.actions)
  const positions = [...visited, replayed.position]
  const screens = positions.slice(entry.actions.length).map((position, index) => ({
    ...sceneEvidence(position, positions[entry.actions.length + index - 1], replayed.actions[entry.actions.length + index - 1]?.option),
    route: { seed: proof.seed, actions: mainRoute.actions.slice(0, entry.actions.length + index) },
    text: feedbackLines(position.record), choices: position.menu.choices,
  }))
  const material = { ...branchMaterial(content, blockId, outlines, screens.flatMap(row => row.contentIds)), proof: screens, proofAuthor: proof.author }
  const allItems = branchMaterial(content).items
  screens.forEach((row, index) => {
    const step = entry.actions.length + index
    row.mainId = sceneEvidence(positions[step], positions[step - 1], replayed.actions[step - 1]?.option, allItems).mainId
  })
  const graph = { closures: structure.branch.closures, main: screens.map(row => row.id), mainStates: screens.map(row => row.stateId), content, material,
    scope: material, navigation: mainRoute.actions.map(row => row.choice) }
  if (!closed.length) throw new StartError(`实走记录的最后一个选择没有到达这条支线登记的收场：${structure.branch.closures.map(row => row.id).join('、')}`)
  const finalChoice = `${screen(visited.at(-1))}/${replayed.actions.at(-1).option.id}`
  const pending = visited.slice(entry.actions.length)
  const seen = new Set()
  let probes = 0, failure
  const approvedReplay = {
    entry: { seed: entry.seed, actions: entry.actions }, proof: { seed: proof.seed, actions: proof.actions }, closures: closed,
    scope: [...new Set(material.items.map(row => row.data.file).filter(file => typeof file === 'string'))],
  }
  const unverified = () => {
    if (failure) throw failure
    return { endings: false, gates, meaningful, mainRoute, graph, approvedReplay, search: 'coverage-limited' }
  }
  for (const id of listStarts(api.root)) {
    if (id === proofId || id === startId) continue
    let route
    try { route = readStart(api.root, id) } catch { continue }
    if (route.seed !== entry.seed || !entry.actions.every((action, index) => route.actions[index] && sameAction(action, route.actions[index]))) continue
    let alternate = false
    try {
      await replayStart(api, id, route, async (before, choice, want) => {
        const next = await follow(before, choice, want)
        alternate ||= `${screen(before)}/${choice.id}` !== finalChoice &&
          causedClosures(structure, before, choice, next).some(closure => !closed.includes(closure))
        return next
      })
    } catch (error) { if (error.cause) failure ??= error; continue }
    if (alternate) return { endings: true, gates, meaningful, mainRoute, graph, approvedReplay, search: 'witness' }
  }
  for (const position of pending) {
    const key = situationId(position)
    if (seen.has(key)) continue
    seen.add(key)
    for (const option of position.menu.choices) {
      const row = structure.menus.get(screen(position))?.get(option.id)
      if (option.disabled || (!row && option.kind === 'pick')) continue
      for (const outcome of [undefined, ...option.outcomes?.map(value => value.id) ?? []]) {
        if (++probes > 240) return unverified()
        const other = await follow(position, option, outcome).catch(error => { failure ??= error; return null })
        if (!other) continue
        const endings = `${screen(position)}/${option.id}` !== finalChoice && causedClosures(structure, position, option, other).some(id => !closed.includes(id))
        if (endings) return { endings, gates, meaningful, mainRoute, graph, approvedReplay, search: 'witness' }
        if (!other.menu.position?.ending) pending.push(other)
      }
    }
  }
  return unverified()
}
