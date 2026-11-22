// 每位审查员自己的记录和读取时合成的黑板。
import { readdirSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { resultRecord } from './actions.mjs'
import { appendLine, localFile, readJSON, readLines, shortId, writeJSON, writeText } from './files.mjs'

export const roundOf = root => dirname(dirname(root))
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
  return players(round).flatMap(root => {
    // 先看提交记录。写入方在日志落盘后才清理它，读者至少能从一个文件读到分支。
    const pending = file === 'branches.jsonl'
      ? readJSON(localFile(root, 'session.json'), null)?.pendingBranches ?? [] : []
    const entries = readLines(localFile(root, file))
    return [...new Map([...entries, ...pending].map(entry => [entry.id, entry])).values()].map(entry => ({ root, entry }))
  })
}

const isIssue = entry => entry.kind === 'issue' && entry.id
const actionKind = option => !option?.identity && option?.action === 'open' &&
  option.path?.at(-1)?.id?.startsWith('open:') ? 'open_menu' : option?.action
const confirmed = round => readLines(localFile(round, 'confirmed.jsonl'))
const idOf = entry => entry.id ?? entry.issueId ?? entry.issue
const line = entry => [
  entry.place?.name ?? (typeof entry.place === 'string' ? entry.place : undefined) ?? entry.location ?? '地点未填',
  [entry.option?.targetName, entry.option?.label ?? entry.action].filter(Boolean).join(' / ') || '现场',
  entry.title ?? entry.summary ?? '已确认问题', idOf(entry),
].filter(Boolean).map(oneLine).join(' · ')

export function initialBoard(root) {
  const round = roundOf(root)
  // 临时会话可以放在任意目录，只有 players 下的会话接入黑板。
  if (basename(dirname(root)) !== 'players') return { skipped: [], delivered: [] }
  return {
    skipped: roundRecords(round, 'issues.jsonl')
      .filter(record => record.root !== root && isIssue(record.entry)).map(record => idOf(record.entry)),
    delivered: [],
  }
}

export function confirmedText(root) {
  if (basename(dirname(root)) !== 'players') return ''
  const entries = confirmed(roundOf(root))
  return entries.length ? ['已确认问题', ...entries.map(line)].join('\n') : ''
}

export function receiveBoard(context) {
  const { root, session } = context
  if (basename(dirname(root)) !== 'players') return { text: '', ids: [] }
  const seen = new Set([...session.board.skipped, ...session.board.delivered])
  const fresh = roundRecords(roundOf(root), 'issues.jsonl')
    .filter(record => record.root !== root && isIssue(record.entry) && !seen.has(idOf(record.entry)))
  return {
    ids: fresh.map(record => idOf(record.entry)),
    text: fresh.length ? ['黑板新增', ...fresh.map(record => line(record.entry))].join('\n') : '',
  }
}

function allIssues(root) {
  if (basename(dirname(root)) !== 'players') return readLines(localFile(root, 'issues.jsonl')).filter(isIssue)
  const round = roundOf(root)
  const records = roundRecords(round, 'issues.jsonl').map(record => record.entry).filter(isIssue)
  const published = confirmed(round).map(entry => {
    const original = records.find(record => idOf(record) === idOf(entry))
    return { ...original, ...entry, id: idOf(entry) }
  })
  return [...new Map([...records, ...published].filter(entry => idOf(entry)).map(entry => [idOf(entry), entry])).values()]
}

export function similarIssues(root, option) {
  if (!option?.action) return []
  return allIssues(root).filter(entry => (actionKind(entry.option) ?? entry.action) === option.action)
    .sort((a, b) => Number((b.option?.target ?? b.target) === option.target)
      - Number((a.option?.target ?? a.target) === option.target))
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

export function agree(context, issue, details) {
  if (!allIssues(context.root).some(entry => idOf(entry) === issue)) {
    throw new Error(`找不到问题记录「${issue}」，请核对黑板上的编号`)
  }
  const id = shortId('S')
  const view = context.engine.view(context.state)
  appendLine(localFile(context.root, 'issues.jsonl'), {
    kind: 'same', id, issue, details, place: site(context), text: view.last,
    shownOnBoard: context.session.board.delivered.includes(issue),
  })
  return id
}

export function branchNote(context, entry, reason, result, automatic = false, group) {
  const id = shortId('B')
  const snapshot = writeSnapshot(context, id)
  const record = {
    id, reason, automatic, group, snapshot, world: context.session.world, kit: context.engine.kit,
    forcedDice: context.session.forcedDice, place: site(context),
    option: entry.option, want: entry.want, rollAt: entry.rollAt,
    result: resultRecord(context.engine, context.state, result),
  }
  if (automatic) (context.session.pendingBranches ??= []).push(record)
  else appendLine(localFile(context.root, 'branches.jsonl'), record)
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
