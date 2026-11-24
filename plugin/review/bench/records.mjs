// 每位审查员自己的记录。审查员之间互不读取，由修复者汇总。
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { isFork } from './actions.mjs'
import { appendLine, localFile, readJSON, readLines, shortId, writeJSON, writeText } from './files.mjs'

export const oneLine = text => String(text ?? '').replace(/\s+/g, ' ').trim()

export function players(round) {
  const parent = localFile(round, 'players')
  try {
    return readdirSync(parent, { withFileTypes: true }).filter(entry => entry.isDirectory())
      .map(entry => join(parent, entry.name)).sort()
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

export function roundRecords(round, file) {
  return players(round).flatMap(root => playerRecords(root, file))
}

export function playerRecords(root, file) {
  // 先看提交记录。写入方在日志落盘后才清理它，读者至少能从一个文件读到分支。
  const pending = file === 'branches.jsonl'
    ? readJSON(localFile(root, 'session.json'), null)?.pendingBranches ?? [] : []
  const entries = readLines(localFile(root, file))
  return [...new Map([...entries, ...pending].map(entry => [entry.id, entry])).values()].map(entry => ({ root, entry }))
}

function writeSnapshot(context, id) {
  const path = `snapshots/${id}.json`
  writeJSON(localFile(context.root, path), context.state)
  return path
}

function site(context) {
  const view = context.engine.view(context.state)
  return { id: view.location, name: view.place, stage: view.stage, tick: view.time }
}

export function reviewNote(context, kind, entry, evidence, title, details) {
  const id = shortId(kind === 'issue' ? 'I' : 'G')
  const snapshot = writeSnapshot(context, id)
  const record = {
    id, kind, title, details, snapshot, world: context.session.world, kit: context.engine.kit,
    place: site(context), recent: [...context.session.recent],
    option: entry?.option, want: entry?.want, rollAt: entry?.rollAt,
    result: evidence ?? {
      text: context.engine.view(context.state).last ?? '', diff: {},
    },
  }
  appendLine(localFile(context.root, kind === 'issue' ? 'issues.jsonl' : 'good.jsonl'), record)
  return id
}

export function branchNote(context, entry) {
  const id = shortId('B')
  const snapshot = isFork(entry.fork) ? writeSnapshot(context, id) : undefined
  const record = {
    ...entry, id, automatic: true, snapshot, world: context.session.world, kit: context.engine.kit,
    forcedDice: context.session.forcedDice, place: site(context),
  }
  ;(context.session.pendingBranches ??= []).push(record)
  return id
}

export function flushBranches(context) {
  const pending = context.session.pendingBranches ?? []
  if (!pending.length) return
  const file = localFile(context.root, 'branches.jsonl')
  const byId = new Map([...readLines(file), ...pending].map(entry => [entry.id, entry]))
  writeText(file, [...byId.values()].map(entry => JSON.stringify(entry) + '\n').join(''))
  context.session.pendingBranches = []
  writeJSON(localFile(context.root, 'session.json'), context.session)
}
