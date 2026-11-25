/*
 * 保存单个试玩者的反馈和分叉证据，并提供跨试玩汇总读取。
 */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { snapshot } from './session.mjs'
import { appendLine, localFile, readJSON, readLines, shortId, writeJSON, writeText } from './files.mjs'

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

function writeSnapshot(context, id, route = snapshot(context.session)) {
  const path = `snapshots/${id}.json`
  writeJSON(localFile(context.root, path), route)
  return path
}

export function reviewNote(context, kind, anchor, entry, result, title, details) {
  const id = shortId(kind === 'issue' ? 'I' : 'G')
  const route = snapshot(context.session)
  if (anchor === 'last') route.actions.pop()
  const record = {
    id, kind, title, details, snapshot: writeSnapshot(context, id, route),
    world: context.api.root, recent: context.session.recent,
    option: entry?.option, want: entry?.want, result: result ?? context.position.record,
  }
  appendLine(localFile(context.root, kind === 'issue' ? 'issues.jsonl' : 'good.jsonl'), record)
  return id
}

export function branchNote(context, entry) {
  const id = shortId('B')
  const route = snapshot(context.session)
  context.session.pendingBranches.push({
    ...entry, id, automatic: true, world: context.api.root, start: route,
  })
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
