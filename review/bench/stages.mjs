// 从实走的选择中搜索每个阶段的起点，保存可重放的路线。
import { actionSpec, alternatives, execute, resultRecord } from './actions.mjs'
import { openWorld, sameRoll } from './adapter.mjs'
import { argsFor, cli, localFile, outputDirectory, requireOption, writeJSON } from './files.mjs'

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

function search(engine, starts, stage, target, distance, order) {
  const goals = engine.searchGoals(stage)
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
      const option = actionSpec(path)
      const natural = execute(engine, current.state, option)
      const results = natural.rolls.some(roll => roll.player) ? [
        natural, ...alternatives(engine, current.state, option).flatMap(row =>
          row.result && row.want && row.want !== natural.rolls.find(roll => sameRoll(roll, row.rollAt))?.outcome ? [row.result] : []),
      ] : [natural]
      for (const result of results) {
        const view = engine.view(result.state)
        const key = engine.searchKey(result.state)
        const change = option.action === 'wait' || key !== current.key
        if (!change && view.stage !== target) continue
        const depth = current.depth + 1
        const next = { state: result.state, before: current.state, prev: current, option, result, view, depth, key }
        if (view.stage === target) {
          if (!foundKeys.has(key)) {
            found.push(next)
            foundKeys.add(key)
            firstFound = Math.min(firstFound, expanded)
            if (found.length === 4) return { found, expanded }
          }
          continue
        }
        if (order.indexOf(view.stage) > order.indexOf(target)) continue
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
    steps.push({ option: current.option, ...record, proof: engine.proof(current.state) })
  }
  return steps.reverse()
}

export async function stages(world, out) {
  const engine = await openWorld(world)
  const opened = { state: engine.start(seed).state }
  const distance = distances(engine)
  const order = engine.story.map(stage => stage.id)
  const manifest = []
  let starts = [opened]
  for (const [index, target] of order.entries()) {
    const from = engine.story.find(stage => stage.id === engine.view(starts[0].state).stage)
    const result = index === 0 ? { found: [opened], expanded: 0 } : search(engine, starts, from, target, distance, order)
    if (!result.found.length) {
      manifest.push({ stage: target, status: '未找到', expanded: result.expanded })
      continue
    }
    starts = result.found
    const closest = starts[0]
    const steps = stepsTo(engine, closest)
    const filename = `stage-${index + 1}-${target.replace(/[^\w-]/g, '_')}.json`
    const view = engine.view(closest.state)
    const entry = { stage: target, status: '找到', file: filename, steps: steps.length,
      place: view.place, expanded: result.expanded, forcedDice: steps.some(entry => entry.forced) }
    writeJSON(localFile(out, filename), {
      world: engine.root, seed, stage: target, forcedDice: entry.forcedDice, snapshot: closest.state, steps,
    })
    manifest.push(entry)
  }
  writeJSON(localFile(out, 'stages.json'), { world: engine.root, seed, stages: manifest })
  return manifest.map(entry => entry.status === '找到'
    ? `${entry.stage} · 找到 · ${entry.place} · ${entry.steps} 步${entry.forcedDice ? ' · 有指定骰子' : ''}`
    : `${entry.stage} · 未找到 · 搜索了 ${entry.expanded} 个局面`).join('\n')
}

await cli(import.meta.url, async argv => {
  const usage = 'stages.mjs --world <游戏目录> --out <目录>'
  const args = argsFor(argv, { world: 1, out: 1 }, 0, 0, usage)
  const world = requireOption(args.world, 'world', usage)
  const out = outputDirectory(requireOption(args.out, 'out', usage), [world])
  console.log(await stages(world, out))
  console.log('起点清单已写入 stages.json。')
})
