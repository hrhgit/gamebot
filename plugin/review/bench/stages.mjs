// 从实走的选择中搜索每个阶段的起点，保存可重放的路线。
import { alternatives, execute, resultRecord } from './actions.mjs'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { dirname } from 'node:path'
import { openWorld } from './kit-loader.mjs'
import { argsFor, cli, errorText, localFile, outputDirectory, readJSON, requireOption, withLock, writeJSON } from './files.mjs'

const seed = 1
const maxExpanded = 900
const maxDepth = 90
const maxQueued = 200
const usefulActions = new Set(['give', 'take', 'unlock', 'open', 'force', 'row_boat', 'wade',
  'talk_way_in', 'beg_queen', 'rest', 'decipher', 'read', 'drop'])

function distances(engine) {
  const reverse = new Map(engine.locations.map(place => [place.id, []]))
  for (const place of engine.locations) {
    for (const edge of engine.exits(place.id)) reverse.get(edge.id).push({ id: place.id, cost: edge.gated ? 4 : 1 })
  }
  const cache = new Map()
  return (from, target) => {
    if (!target) return 100
    if (!cache.has(target)) {
      const costs = new Map([[target, 0]])
      const queue = [target]
      for (let index = 0; index < queue.length; index++) {
        const here = queue[index]
        for (const edge of reverse.get(here) ?? []) {
          const cost = costs.get(here) + edge.cost
          if ((costs.get(edge.id) ?? Infinity) <= cost) continue
          costs.set(edge.id, cost)
          queue.push(edge.id)
        }
      }
      cache.set(target, costs)
    }
    return cache.get(target).get(from) ?? 80
  }
}

function searchOptions(engine, state, view, goals, distance) {
  const search = []
  if (view.encounter) search.push(...engine.actionPaths(state))
  const walk = engine.walkMenu(state)
  const menu = engine.choices(walk.state).choices
  // 目标较远时只试出口、地方动作和等待。临近或受阻时才探索附近的物品与角色。
  const local = distance <= 6 || view.encounter
  const destinations = menu.filter(choice => choice.direction).map(choice => [...walk.path, choice])
  search.push(...destinations)
  for (const choice of menu) {
    if (choice.type === 'wait' || choice.type === 'place') search.push([...walk.path, choice])
  }
  const targeted = new Map()
  for (const goal of goals) {
    if (!engine.availableGoal(goal, view)) continue
    const target = goal.item && !view.inventory.some(item => item.id === goal.item) ? goal.item : goal.target
    if (!targeted.has(target)) targeted.set(target, [])
    targeted.get(target).push(goal)
  }
  const neighbors = [...view.people, ...view.items]
  for (const entry of neighbors) {
    const hints = targeted.get(entry.id) ?? []
    if (!local && !hints.length && !view.people.some(person => person.id === entry.id)) continue
    const object = engine.objectMenu(state, entry.id)
    for (const path of engine.actionPaths(object.state, object.path)) {
      const last = path.at(-1)
      const desired = hints.some(goal => goal.action === last.action || goal.item === entry.id)
      if (desired || ((local || ['give', 'row_boat', 'wade', 'talk_way_in', 'beg_queen'].includes(last.action)) &&
          usefulActions.has(last.action) && last.action !== 'drop')) search.push(path)
    }
    const speech = hints.flatMap(goal => goal.speech ? [goal.speech] : [])
    if (speech.length && engine.choices(object.state).choices.some(choice => choice.opens === 'talk')) {
      search.unshift(...engine.searchSpeech(object.state, object.path, speech))
    }
  }
  return [...new Map(search.map(path => [JSON.stringify(path.map(choice => choice.id)), path])).values()]
}

function trials(engine, state, option) {
  const natural = execute(engine, state, option)
  if (!natural.rolls.some(roll => roll.player)) return [{ result: natural }]
  return [{ result: natural }, ...alternatives(engine, state, option).filter(row =>
    row.result && row.want && row.want !== natural.rolls.find(roll => engine.sameRoll(roll, row.rollAt))?.outcome)]
}

function search(engine, starts, stage, target, distance, order, run, rememberEnding, acceptEnding = false) {
  const goals = engine.searchGoals(stage)
  const reached = view => view.stage === target || (Boolean(view.ending) && (target === undefined || acceptEnding))
  const estimate = (state, view) => {
    const viable = goals.filter(goal => engine.availableGoal(goal, view))
    return Math.min(30, ...viable.map(goal => {
      const needItem = goal.item && !view.inventory.some(item => item.id === goal.item)
      const destination = engine.locate(state, needItem ? goal.item : goal.target)
      return distance(view.location, destination) + (needItem ? 5 : 0) +
        engine.unmetNeeds(goal, view)
    }))
  }
  const pending = starts.map(start => {
    const view = engine.view(start.state)
    const remaining = estimate(start.state, view)
    return { ...start, view, cost: 0, depth: 0, distance: remaining, score: remaining * 3,
      key: engine.searchKey(start.state) }
  })
  const seen = new Map(pending.map(node => [node.key, 0]))
  const found = []
  const foundKeys = new Set()
  const expandedAt = new Map()
  const band = view => JSON.stringify([view.location, view.hour, view.encounter])
  const rank = node => node.score + (expandedAt.get(band(node.view)) ?? 0) * 15
  let firstFound = Infinity
  let expanded = 0
  while (pending.length && expanded < maxExpanded && expanded <= firstFound + 12) {
    pending.sort((a, b) => rank(a) - rank(b) || a.distance - b.distance)
    const current = pending.shift()
    if (current.depth >= maxDepth) continue
    const area = band(current.view)
    expandedAt.set(area, (expandedAt.get(area) ?? 0) + 1)
    expanded++
    for (const path of searchOptions(engine, current.state, current.view, goals, current.distance)) {
      const option = engine.actionSpec(path)
      for (const { result, fallbacks } of run(engine, current.state, option)) {
        const view = engine.view(result.state)
        const key = engine.searchKey(result.state)
        const change = option.action === 'wait' || key !== current.key
        if (!change && !reached(view)) continue
        const depth = current.depth + 1
        const next = { state: result.state, before: current.state, prev: current, option, result, fallbacks, view, depth, key }
        if (view.ending) rememberEnding?.(next)
        if (reached(view)) {
          if (!foundKeys.has(key)) {
            found.push(next)
            foundKeys.add(key)
            firstFound = Math.min(firstFound, expanded)
            if (target === undefined || found.length === 4) return { found, expanded }
          }
          continue
        }
        if (target !== undefined && order.indexOf(view.stage) > order.indexOf(target)) continue
        const gain = Math.max(0, view.health - current.view.health)
        const loss = Math.max(0, current.view.health - view.health)
        const cost = current.cost + 0.65 + (result.forced ? 0.55 : 0) + loss * 0.35 - gain * 0.05
        if ((seen.get(key) ?? Infinity) <= cost) continue
        seen.set(key, cost)
        next.distance = estimate(result.state, view)
        next.cost = cost
        next.score = next.distance * 3 + cost
        pending.push(next)
      }
    }
    if (pending.length > maxQueued) {
      pending.sort((a, b) => rank(a) - rank(b))
      for (const node of pending.splice(maxQueued)) {
        if (seen.get(node.key) === node.cost) seen.delete(node.key)
      }
    }
  }
  return { found, expanded }
}

function stepsTo(engine, node) {
  const steps = []
  for (let current = node; current?.result; current = current.prev) {
    const record = resultRecord(engine, current.before, current.result)
    steps.push({ option: current.option, ...record, proof: engine.proof(current.state),
      ...(current.fallbacks?.length ? { fallbacks: current.fallbacks } : {}) })
  }
  return steps.reverse()
}

export async function stages(world, out, kit, failAll = false, fromStages) {
  // 先撤掉清单，再按产物结构清理路线，包括上次中断时已写出的路线。
  const manifestFile = localFile(out, 'stages.json')
  const prior = readJSON(manifestFile, null)
  if (existsSync(manifestFile) && (typeof prior?.world !== 'string' || !Array.isArray(prior.stages))) {
    throw new Error('输出目录已有其他用途的 stages.json，请换一个目录')
  }
  rmSync(manifestFile, { force: true })
  for (const entry of readdirSync(out, { withFileTypes: true })) {
    if (entry.isFile() && /^(?:stage-\d+-[\w-]+|ending)\.json$/.test(entry.name)) {
      const file = localFile(out, entry.name)
      let route
      try { route = readJSON(file) } catch { continue }
      if (typeof route?.world === 'string' && typeof route.stage === 'string' && route.snapshot && Array.isArray(route.steps)) {
        rmSync(file)
      }
    }
  }
  const engine = await openWorld(world, { kit })
  const opened = { state: engine.start(seed).state }
  const distance = distances(engine)
  const order = engine.story.map(stage => stage.id)
  const manifest = []
  const rejected = new Map()
  const run = failAll ? (game, state, option) => {
    let trial
    try { trial = game.tryWorst(state, option) } catch (error) { trial = { reason: errorText(error) } }
    if (trial.result) return [trial]
    rejected.set(trial.reason, (rejected.get(trial.reason) ?? 0) + 1)
    return []
  } : trials
  let endingNode = engine.view(opened.state).ending ? opened : undefined
  const rememberEnding = failAll ? node => { endingNode ??= node } : undefined
  const saveRoute = (node, filename, stage) => {
    const steps = stepsTo(engine, node)
    const forcedDice = steps.some(step => step.forced)
    const file = localFile(out, filename)
    if (existsSync(file)) throw new Error(`输出目录已有「${filename}」，请换一个目录`)
    writeJSON(file, {
      world: engine.root, seed, stage, forcedDice, ...(failAll ? { failAll } : {}), snapshot: node.state, steps,
    })
    return { file: filename, steps: steps.length, forcedDice,
      ...(failAll ? { fallbacks: steps.reduce((count, step) => count + (step.fallbacks?.length ?? 0), 0) } : {}) }
  }
  let starts = [opened]
  const stageOf = node => engine.story.find(stage => stage.id === engine.view(node.state).stage)
  for (const [index, target] of order.entries()) {
    const from = stageOf(starts[0])
    const result = from.id === target ? { found: starts, expanded: 0 }
      : search(engine, starts, from, target, distance, order, run, rememberEnding)
    if (!result.found.length) {
      manifest.push({ stage: target, status: '未找到', expanded: result.expanded })
      continue
    }
    starts = result.found
    const closest = starts[0]
    const filename = `stage-${index + 1}-${target.replace(/[^\w-]/g, '_')}.json`
    const view = engine.view(closest.state)
    manifest.push({ stage: target, status: '找到', place: view.place, expanded: result.expanded,
      ...saveRoute(closest, filename, target) })
  }
  const fallbackLabel = entry => entry.fallbacks ? ` · ${entry.fallbacks} 次掷不出失败，改用最差可达分档` : ''
  const lines = manifest.map(entry => entry.status === '找到'
    ? `${entry.stage} · 找到 · ${entry.place} · ${entry.steps} 步${entry.forcedDice ? ' · 有指定骰子' : ''}${fallbackLabel(entry)}`
    : `${entry.stage} · 未找到 · 搜索了 ${entry.expanded} 个局面`)
  const report = { world: engine.root, seed, stages: manifest }
  if (failAll) {
    let expanded = 0
    if (!endingNode && order.length) {
      ({ expanded } = search(engine, starts, stageOf(starts[0]), undefined, distance, order, run, rememberEnding))
    }
    report.failAll = true
    report.ending = { status: '未找到', expanded }
    if (endingNode) {
      const view = engine.view(endingNode.state)
      const name = engine.endingName(view.ending?.id ?? view.ending)
      report.ending = { status: '找到', name, ending: view.ending, place: view.place, expanded,
        ...saveRoute(endingNode, 'ending.json', view.stage) }
    }
    const ending = report.ending
    report.rejected = Object.fromEntries(rejected)
    lines.unshift('搜索方式 · 玩家判定一律按失败，掷不出失败的按最差的一档')
    lines.push(ending.status === '找到'
      ? `结局 · 找到 · ${ending.name} · ${ending.place} · ${ending.steps} 步${fallbackLabel(ending)}`
      : `结局 · 未找到 · 追加搜索了 ${ending.expanded} 个局面`)
    for (const [reason, count] of rejected) lines.push(`略过 ${count} 次试演 · ${reason}`)
    if (fromStages) {
      const initial = readJSON(fromStages).stages
      report.starts = []
      for (const entry of initial.filter(row => row.status === '找到')) {
        const snapshot = readJSON(localFile(dirname(fromStages), entry.file))
        const origin = { state: engine.restore(snapshot.snapshot) }
        const stage = stageOf(origin)
        const target = order[order.indexOf(stage.id) + 1]
        const result = engine.view(origin.state).ending ? { found: [origin], expanded: 0 }
          : search(engine, [origin], stage, target, distance, order, run, undefined, true)
        const row = { stage: stage.id, target: target ?? '结局', status: result.found.length ? '找到' : '未找到', expanded: result.expanded }
        report.starts.push(row)
        lines.push(`从 ${row.stage} 出发 · ${row.status}下一阶段或结局`)
      }
    }
  }
  writeJSON(manifestFile, report)
  return lines.join('\n')
}

await cli(import.meta.url, async argv => {
  const usage = 'stages.mjs --world <游戏目录> --out <目录> [--kit <目录>] [--fail-all [--from-stages <普通起点清单>]]'
  const args = argsFor(argv, { world: 1, out: 1, kit: 1, 'fail-all': 0, 'from-stages': 1 }, 0, 0, usage)
  const world = requireOption(args.world, 'world', usage)
  const out = outputDirectory(requireOption(args.out, 'out', usage), [world])
  if (args['from-stages'] && !args['fail-all']) throw new Error('--from-stages 仅在 --fail-all 时使用')
  console.log(await withLock(out, '.stages.lock', () => stages(world, out, args.kit, Boolean(args['fail-all']), args['from-stages'])))
  console.log('起点清单已写入 stages.json。')
})
