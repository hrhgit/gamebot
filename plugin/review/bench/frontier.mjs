// 合并实际执行后的分支状态，调度方可把其中一个分发成新会话。
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { isDeepStrictEqual as equal } from 'node:util'
import { branchEffect, execute, isFork, resultRecord } from './actions.mjs'
import { openWorld } from './kit-loader.mjs'
import { argsFor, cli, commandError, errorText, localFile, outputDirectory, readJSON, requireOption, withLock, writeJSON, writeText } from './files.mjs'
import { players, playerRecords, roundRecords } from './records.mjs'
import { branchKey, branchWhat, initSession, saveSession } from './session.mjs'

const priority = row => row.entry.fork === 'stage' ? 0 : 1
const order = (a, b) => priority(a) - priority(b) || Number(b.failed) - Number(a.failed)
const prefer = (a, b) => priority(a) - priority(b) || Number(a.forcedDice) - Number(b.forcedDice) || b.healthBefore - a.healthBefore
const version = 5
class UnavailableAssignment extends Error {}

function worldLoader(override) {
  const worlds = new Map()
  return (directory, kit) => {
    const selected = override ?? kit
    const key = JSON.stringify([directory, selected])
    if (!worlds.has(key)) worlds.set(key, openWorld(directory, { kit: selected }))
    return worlds.get(key)
  }
}

async function collect(notes, worldFor, requested, assignedBranches) {
  const buckets = new Map()
  const reserved = new Set()
  const errors = []
  const mismatches = []
  for (const { root, entry } of notes) {
    const eligible = isFork(entry.fork)
    const assigned = assignedBranches.has(entry.id)
    if (!eligible && !assigned) continue
    try {
      const engine = await worldFor(entry.world, entry.kit)
      const start = engine.restore(readJSON(localFile(root, entry.snapshot)))
      const result = execute(engine, start, entry.option, { recorded: entry.result,
        want: entry.want, rollAt: entry.rollAt })
      const roll = result.rolls.find(roll => entry.rollAt ? engine.sameRoll(roll, entry.rollAt) : roll.player)
      const observed = resultRecord(engine, start, result)
      const original = entry.result
      const expectedDiff = { ...observed.diff }
      if ((entry.option.identity ?? 0) < 3 && original?.diff?.memory === undefined) delete expectedDiff.memory
      if (!original || !equal([original.prefixes ?? [], original.text, original.diff],
          [observed.prefixes, observed.text, expectedDiff]) || !equal(original.menu, observed.menu) ||
          result.unverifiedDice || result.unmatchedPatches.length ||
          (entry.want && (roll?.inferred || roll?.outcome !== entry.want))) {
        mismatches.push(`${entry.id} · ${entry.option.label}`)
        continue
      }
      const from = engine.view(start)
      const dice = entry.kind !== 'closed' && roll && !roll.inferred ? roll : undefined
      const what = branchWhat(result.option, dice)
      const gate = branchKey(what, branchEffect(observed.diff))
      const key = createHash('sha256').update(gate).digest('hex')
      if (assigned) reserved.add(key)
      const id = 'F' + key.slice(0, 16)
      if (!eligible || (requested && id !== requested)) continue
      const view = engine.view(result.state)
      const previous = buckets.get(key)
      const failed = !roll?.inferred && roll?.outcome === 'failure'
      const candidate = { key, gate, what, id, root, entry, failed, outcome: engine.outcomes[dice?.outcome], from: from.place,
        forcedDice: Boolean(result.forced || entry.forcedDice || entry.want), healthBefore: from.health,
        view: { place: view.place, stageName: view.stageName, health: view.health },
        ...(requested && { engine, result }) }
      const representative = previous && prefer(previous, candidate) <= 0 ? previous : candidate
      buckets.set(key, { ...representative, count: (previous?.count ?? 0) + 1 })
    } catch (error) {
      errors.push(`${entry.id} · 无法载入分支 · ${errorText(error)}`)
    }
  }
  return { buckets, reserved, errors, mismatches }
}

export async function frontier(round, assignment, kit, report = false) {
  const assignedFile = localFile(round, 'assigned.json')
  const assigned = readJSON(assignedFile, {})
  const worldFor = worldLoader(kit)
  const walked = new Set()
  const oldWalked = new Set()
  for (const root of players(round)) {
    const session = readJSON(localFile(root, 'session.json'), null)
    const origin = session?.origin
    if (origin?.branchKey && !origin.released) assigned[origin.branchKey] ??= origin
    for (const step of session?.steps ?? []) {
      if (!step.option?.path?.length) continue
      const rolls = (step.rolls ?? []).filter(roll => roll.player && !roll.inferred)
      for (const roll of [undefined, ...rolls]) {
        const what = branchWhat(step.option, roll)
        if (step.effect) walked.add(branchKey(what, step.effect))
        else oldWalked.add(what)
      }
    }
  }
  const origins = new Map(Object.values(assigned).map(origin => [origin.branch, origin]))
  const assignedBranches = new Set(origins.keys())
  const indexFile = localFile(round, 'reports/frontier-index.json')
  const id = assignment?.[0]
  const hint = id && readJSON(indexFile, {})[id]
  let scan
  if (hint && /^p\d+$/.test(hint.player) && [...origins.values()].every(origin => origin.situationVersion === version)) {
    const root = localFile(round, `players/${hint.player}`)
    const notes = playerRecords(root, 'branches.jsonl').filter(row => row.entry.id === hint.branch)
    scan = await collect(notes, worldFor, id, assignedBranches)
  }
  // Replay even with an index hint. A full scan also recovers the gate keys of older assignments.
  if (!scan?.buckets.size) scan = await collect(roundRecords(round, 'branches.jsonl'), worldFor, id, assignedBranches)
  const { buckets, reserved, errors, mismatches } = scan
  const blocked = row => assigned[row.key] || reserved.has(row.key) || walked.has(row.gate) || oldWalked.has(row.what)
  const pending = [...buckets.values()].filter(row => !blocked(row)).sort(order)
  const lines = [...errors]
  if (!assignment) lines.push(`待派 ${pending.length} 个局面，已派 ${origins.size} 个局面。`)
  if (mismatches.length) lines.push(`和登记时不一致（${mismatches.length} 项）`, ...mismatches)
  if (!assignment) {
    for (const { id, entry, view, count, outcome } of pending) {
      lines.push(`${id} · ${view.place} · ${view.stageName} · ${entry.option.label}${outcome ? ` · ${outcome}` : ''}` +
        ` · 生命 ${view.health}` +
        ` · ${entry.reason} · ${entry.id}${count > 1 ? `（${count} 条同关口结果）` : ''}`)
    }
    const text = lines.join('\n')
    if (report) {
      writeJSON(indexFile, Object.fromEntries(pending.map(row => [row.id, { player: basename(row.root), branch: row.entry.id }])))
      writeText(localFile(round, 'reports/frontier.txt'), text + '\n')
    }
    return text
  }
  const [, name] = assignment
  const matches = pending.filter(row => row.id === id)
  if (matches.length !== 1) {
    const message = '局面标识已失效、已派出或不唯一，请重新运行 frontier 查看清单'
    if (!matches.length && [...buckets.values()].some(row => row.id === id && blocked(row))) throw new UnavailableAssignment(message)
    throw new Error(message)
  }
  const [row] = matches
  if (!/^[\p{L}\p{N}_-]+$/u.test(name) || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name)) {
    throw new Error('审查员名字须由字母、汉字、数字、下划线或连字符组成，请换一个名字')
  }
  const root = localFile(round, join('players', name))
  if (existsSync(root)) throw new Error('审查员目录已存在，请换一个名字')
  const { entry, engine, result, key, view } = row
  const actual = entry.group && [entry.group.option ?? entry.option.label, engine.outcomes[entry.group.outcome]].filter(Boolean).join(' · ')
  const why = `${row.from}的「${entry.option.label}${row.outcome ? ` · ${row.outcome}` : ''}」` +
    `${actual ? `，相比已走过的「${actual}」` : ''}，${entry.reason.replace(/[。！？]+$/, '')}。`
  const origin = { branch: entry.id, branchKey: key, situationVersion: version, player: name, why, forcedDice: row.forcedDice }
  const { context } = initSession(root, engine, {
    mode: 'inspect', origin, state: result.state,
  })
  saveSession(context)
  assigned[key] = origin
  writeJSON(assignedFile, assigned)
  lines.push(`已把局面 ${id}（分支 ${entry.id}）派给 ${name}，起点在${view.place}，主线${view.stageName}。`)
  return lines.join('\n')
}

await cli(import.meta.url, async argv => {
  const usage = 'frontier.mjs --round <轮目录> [--report | --assign <局面标识> <名字> | --release <名字>] [--kit <目录>]'
  const args = argsFor(argv, { round: 1, report: 0, assign: 2, release: 1, kit: 1 }, 0, 0, usage)
  if (args.report && (args.release || args.assign)) throw new Error(usage)
  const round = outputDirectory(resolve(requireOption(args.round, 'round', usage)))
  if (args.release) {
    if (args.assign || !/^p\d+$/.test(args.release)) throw new Error('请指定一个可退回的试玩者')
    await withLock(round, '.frontier.lock', () => {
      const file = localFile(round, `players/${args.release}/session.json`)
      const session = readJSON(file, null)
      if (session?.origin?.branch && !session.origin.released) {
        session.origin.released = true
        writeJSON(file, session)
      }
      const assigned = localFile(round, 'assigned.json')
      const previous = readJSON(assigned, {})
      writeJSON(assigned, Object.fromEntries(Object.entries(previous).filter(([, origin]) => origin.player !== args.release)))
    })
    return
  }
  try {
    const result = args.assign
      ? await withLock(round, '.frontier.lock', () => frontier(round, args.assign, args.kit))
      : await frontier(round, undefined, args.kit, args.report)
    if (!args.report) console.log(result)
  } catch (error) {
    if (!(error instanceof UnavailableAssignment)) throw error
    console.error(commandError(error))
    process.exitCode = 3
  }
})
