// 合并实际执行后的分支状态，调度方可把其中一个分发成新会话。
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execute, situation } from './actions.mjs'
import { openWorld, outcomes, sameRoll } from './adapter.mjs'
import { argsFor, cli, errorText, localFile, outputDirectory, readJSON, requireOption, withLock, writeJSON } from './files.mjs'
import { initialBoard, players, roundRecords } from './records.mjs'
import { initSession, saveSession } from './session.mjs'

const situationKey = (engine, state) => createHash('sha256').update(situation(engine, state)).digest('hex')

function worldLoader() {
  const worlds = new Map()
  return directory => {
    if (!worlds.has(directory)) worlds.set(directory, openWorld(directory))
    return worlds.get(directory)
  }
}

async function collect(round, worldFor) {
  const buckets = new Map()
  const errors = []
  const notes = roundRecords(round, 'branches.jsonl')
  for (const { root, entry } of notes) {
    try {
      const engine = await worldFor(entry.world)
      const start = engine.restore(readJSON(localFile(root, entry.snapshot)))
      const result = execute(engine, start, entry.option, { recorded: entry.result,
        want: entry.want, rollAt: entry.rollAt })
      const roll = result.rolls.find(roll => entry.rollAt ? sameRoll(roll, entry.rollAt) : roll.player)
      if (result.unmatchedPatches.length || (entry.want && (roll?.inferred || roll?.outcome !== entry.want))) {
        throw new Error('当前世界的骰子结果与登记不同，请检查游戏版本')
      }
      const view = engine.view(result.state)
      const key = situationKey(engine, result.state)
      const previous = buckets.get(key)
      const failed = !roll?.inferred && roll?.outcome === 'failure'
      const candidate = { key, entry, engine, result, view, failed, roll,
        id: 'F' + key.slice(0, 16) }
      const representative = previous && (previous.failed || !failed) ? previous : candidate
      buckets.set(key, { ...representative, count: (previous?.count ?? 0) + 1 })
    } catch (error) {
      errors.push(`${entry.id} · 无法载入分支 · ${errorText(error)}`)
    }
  }
  return { buckets, errors }
}

export async function frontier(round, assignment) {
  const assignedFile = localFile(round, 'assigned.json')
  const assigned = readJSON(assignedFile, {})
  const worldFor = worldLoader()
  const warnings = []
  for (const root of players(round)) {
    const session = readJSON(localFile(root, 'session.json'), null)
    const origin = session?.origin
    if (!origin?.branchKey) continue
    try {
      if (origin.situationVersion === 2) {
        assigned[origin.branchKey] ??= origin
      } else {
        const engine = await worldFor(session.world)
        const start = engine.restore(readJSON(localFile(root, 'checkpoints/0.json')))
        const branchKey = situationKey(engine, start)
        if (branchKey !== origin.branchKey) delete assigned[origin.branchKey]
        assigned[branchKey] ??= { ...origin, branchKey, situationVersion: 2 }
      }
    } catch (error) {
      assigned[origin.branchKey] ??= origin
      warnings.push(`旧派发记录 ${origin.branch} 未能核对起点 · ${errorText(error)}`)
    }
  }
  const { buckets, errors } = await collect(round, worldFor)
  const assignedBranches = new Set(Object.values(assigned).map(origin => origin.branch))
  const pending = [...buckets.values()].filter(row => !assigned[row.key] && !assignedBranches.has(row.entry.id))
    .sort((a, b) => Number(b.failed) - Number(a.failed))
  const lines = [...warnings, ...errors, `待派 ${pending.length} 个局面，已派 ${Object.keys(assigned).length} 个局面。`]
  if (!assignment) {
    for (const { id, entry, view, count, roll } of pending) {
      const outcome = roll?.inferred ? '分档待核实' : outcomes[roll?.outcome]
      lines.push(`${id} · ${view.place} · ${view.stageName} · ${entry.option.label}${outcome ? ` · ${outcome}` : ''}` +
        ` · 生命 ${view.health}` +
        ` · ${entry.reason} · ${entry.id}${count > 1 ? `（${count} 条同局面记录）` : ''}`)
    }
    return lines.join('\n')
  }
  const [id, name] = assignment
  const matches = pending.filter(row => row.id === id)
  if (matches.length !== 1) throw new Error('局面标识已失效、已派出或不唯一，请重新运行 frontier 查看清单')
  const [row] = matches
  if (!/^[\p{L}\p{N}_-]+$/u.test(name) || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name)) {
    throw new Error('审查员名字须由字母、汉字、数字、下划线或连字符组成，请换一个名字')
  }
  const root = localFile(round, join('players', name))
  if (existsSync(root)) throw new Error('审查员目录已存在，请换一个名字')
  const { entry, engine, result, key, view } = row
  const origin = { branch: entry.id, branchKey: key, situationVersion: 2, player: name, forcedDice: Boolean(entry.want) }
  const { context } = initSession(root, engine, {
    mode: 'inspect', origin, state: result.state, board: initialBoard(root),
  })
  saveSession(context)
  assigned[key] = origin
  writeJSON(assignedFile, assigned)
  lines.push(`已把局面 ${id}（分支 ${entry.id}）派给 ${name}，起点在${view.place}，主线${view.stageName}。`)
  return lines.join('\n')
}

await cli(import.meta.url, async argv => {
  const usage = 'frontier.mjs --round <轮目录> [--assign <局面标识> <名字>]'
  const args = argsFor(argv, { round: 1, assign: 2 }, 0, 0, usage)
  const round = outputDirectory(resolve(requireOption(args.round, 'round', usage)))
  const result = args.assign
    ? await withLock(round, '.frontier.lock', () => frontier(round, args.assign))
    : await frontier(round)
  console.log(result)
})
