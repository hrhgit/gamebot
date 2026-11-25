/*
 * 重放已登记的公开分叉，按起点与结果去重并派发局面。
 */
import { existsSync } from 'node:fs'
import { withWorld, screenKey } from './api.mjs'
import { argsFor, cli, errorText, localFile, outputDirectory, readJSON, requireOption, withLock, writeJSON, writeText } from './files.mjs'
import { players, roundRecords } from './records.mjs'
import { follow, initSession, matches, replay, saveSession } from './session.mjs'

const assignmentFile = round => localFile(round, 'assigned.json')
const keyOf = (option, start, record) => JSON.stringify([
  start.actions.filter(row => row.option.kind === 'go').at(-1)?.option.id ?? null,
  screenKey(start.actions.at(-1)?.record.menu ?? start.initial), option.id, record.outcome,
  [...record.changes].sort(), screenKey(record.menu),
])

async function frontier(round, args) {
  const assigned = readJSON(assignmentFile(round), {})
  const walked = new Set()
  for (const root of players(round)) {
    const session = readJSON(localFile(root, 'session.json'), null)
    if (session?.version !== 2) continue
    if (session.origin?.branchKey && !session.origin.released) assigned[session.origin.branchKey] ??= session.origin
    const start = { initial: session.initial, actions: [...session.prefix] }
    for (const row of session.steps) {
      if (row.record.outcome !== undefined) walked.add(keyOf(row.option, start, row.record))
      start.actions.push(row)
    }
  }
  const lines = [], pending = new Map()
  for (const { entry } of roundRecords(round, 'branches.jsonl')) {
    if (entry.fork !== 'options' || entry.start?.version !== 2) continue
    const key = keyOf(entry.option, entry.start, entry.result)
    if (!assigned[key] && !walked.has(key) && !pending.has(key)) pending.set(key, { entry, key })
  }
  if (args.assign) {
    const [id, name] = args.assign
    if (!/^p\d+$/.test(name)) throw new Error('请使用调度分配的试玩者名字')
    const row = [...pending.values()].find(({ entry }) => `F${entry.id.slice(1)}` === id)
    if (!row) { process.exitCode = 3; return '局面标识已失效或已派出，请重新查看清单。' }
    const root = localFile(round, `players/${name}`)
    if (existsSync(root)) throw new Error('试玩者目录已存在，请换一个名字')
    const { entry, key } = row
    await withWorld(localFile(round, 'play'), async api => {
      const base = await replay(api, entry.start)
      const alternate = await follow(api, base, entry.option, entry.want)
      if (!matches(alternate.record, entry.result)) throw new Error('分叉的重放与保存的证据不同')
      const start = { ...entry.start, actions: [...entry.start.actions, { option: entry.option, want: entry.want, record: alternate.record }] }
      const origin = { branch: entry.id, branchKey: key, player: name,
        why: `从「${entry.option.label} · ${entry.outcome.label}」接着走。` }
      saveSession(await initSession(root, api, { start, origin }))
      assigned[key] = origin
      writeJSON(assignmentFile(round), assigned)
    })
    return `已把局面 ${id} 派给 ${name}。`
  }
  lines.push(`待派 ${pending.size} 个局面，已派 ${Object.keys(assigned).length} 个局面。`)
  for (const { entry } of pending.values()) lines.push(`F${entry.id.slice(1)} · ${entry.option.label} · ${entry.outcome.label} · ${entry.reason}`)
  const output = lines.join('\n')
  if (args.report) writeText(localFile(round, 'reports/frontier.txt'), output + '\n')
  return output
}

await cli(import.meta.url, async argv => {
  const usage = 'frontier.mjs --round <轮目录> [--report | --assign <局面标识> <名字> | --release <名字>]'
  const args = argsFor(argv, { round: 1, report: 0, assign: 2, release: 1 }, 0, 0, usage)
  if ([args.report, args.assign, args.release].filter(Boolean).length > 1) throw new Error(usage)
  const round = outputDirectory(requireOption(args.round, 'round', usage))
  try {
    await withLock(round, '.frontier.lock', async () => {
      if (!args.release) return console.log(await frontier(round, args))
      if (!/^p\d+$/.test(args.release)) throw new Error('请指定试玩者')
      const file = localFile(round, `players/${args.release}/session.json`)
      const session = readJSON(file, null)
      if (session?.origin?.branch) {
        session.origin.released = true
        writeJSON(file, session)
      }
      const previous = readJSON(assignmentFile(round), {})
      writeJSON(assignmentFile(round), Object.fromEntries(Object.entries(previous).filter(([, row]) => row.player !== args.release)))
    })
  } catch (error) { throw new Error(errorText(error)) }
})
