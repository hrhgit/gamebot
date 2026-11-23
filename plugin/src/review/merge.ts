import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, rmdirSync, unlinkSync } from 'node:fs'
import { basename, dirname, posix } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { differences, directoryEntry, inventory, localFile, protectedFile, writeFile, writeJSON, type Manifest } from './files.ts'

const hash = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex')
const changed = '审查期间工作目录有变化'

export interface MergeOperation {
  scope: 'world' | 'team'
  file: string
  kind: '新增' | '替换' | '删除'
  before: string | null
  after: string | null
  state: 'pending' | 'applying' | 'done' | 'restoring' | 'restored'
  tempId?: string
}

export interface MergeJournal {
  phase: 'applying' | 'committed' | 'rolling-back' | 'rolled-back' | 'error'
  originals?: true
  reason?: string
  operations: MergeOperation[]
  teamChecks?: Manifest
  recheck?: boolean
}

export interface MergeContext {
  world: string; team: string; play: string; fix: string
  file: string; mirror?: string; signal: AbortSignal
  afterOperation?(index: number): void
}

function checksum(path: string, directory = false): string | null {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat) return null
  if (directory && stat.isDirectory()) return directoryEntry
  if (!stat.isFile()) throw new Error('目标不是普通文件')
  return hash(readFileSync(path))
}

function operation(scope: MergeOperation['scope'], file: string, before: string | null, after: string | null): MergeOperation {
  return { scope, file, before, after, kind: before === null ? '新增' : after === null ? '删除' : '替换', state: 'pending' }
}

function planFiles(scope: MergeOperation['scope'], before: Manifest, after: Manifest, names: string[]): MergeOperation[] {
  // A file becoming a directory (or vice versa) is two individually reversible writes.
  const swaps = new Set(names.filter(name => before[name] && after[name] && [before[name], after[name]].includes(directoryEntry)))
  const removed = names.filter(name => !Object.hasOwn(after, name) || swaps.has(name))
  if (scope === 'team') removed.sort((a, b) => b.length - a.length)
  return [
    ...removed.map(name => operation(scope, name, before[name], null)),
    ...names.filter(name => Object.hasOwn(after, name)).map(name => operation(scope, name, swaps.has(name) ? null : before[name] ?? null, after[name])),
  ]
}

export function installedChecks(team: string): Manifest {
  const dir = localFile(team, 'checks')
  if (!lstatSync(dir, { throwIfNoEntry: false })) return {}
  return { checks: directoryEntry, ...Object.fromEntries(Object.entries(inventory(dir, 'tree')).map(([name, digest]) => ['checks/' + name, digest])) }
}

export function planMerge(before: Manifest, after: Manifest, installed?: Manifest | string | null): MergeJournal {
  const names = differences(before, after).filter(file => !protectedFile.test(file))
  const operations = planFiles('world', before, after, names)
  if (installed !== undefined && after['checks/base.mjs'] && names.includes('checks/base.mjs')) {
    const prior = typeof installed === 'string' ? { checks: directoryEntry, 'checks/base.mjs': hash(installed) } : installed ?? {}
    const teamChecks = Object.fromEntries(Object.entries(after).filter(([name]) => name.startsWith('checks/')))
    for (const name of Object.keys(teamChecks)) {
      for (let parent = posix.dirname(name); parent !== '.'; parent = posix.dirname(parent)) teamChecks[parent] = directoryEntry
    }
    operations.push(...planFiles('team', prior, teamChecks, differences(prior, teamChecks)))
    return { phase: 'applying', operations, teamChecks }
  }
  return { phase: 'applying', operations }
}

function target(ctx: MergeContext, op: MergeOperation) {
  return localFile(op.scope === 'team' ? ctx.team : ctx.world, op.file)
}

function source(ctx: MergeContext, root: 'play' | 'fix', file: string): string {
  if (!lstatSync(ctx[root]).isDirectory()) throw new Error('合并来源不是普通目录')
  return localFile(ctx[root], file)
}

function apply(path: string, expected: string | null, next: string | null, bytes: Buffer | undefined, temp: string | undefined): void {
  if (next !== null && next !== directoryEntry && (!bytes || hash(bytes) !== next)) throw new Error('合并来源校验失败')
  if (checksum(path, true) !== expected) throw new Error(changed)
  if (expected === directoryEntry) rmdirSync(path)
  else if (next === directoryEntry) mkdirSync(path)
  else if (next === null) unlinkSync(path)
  else writeFile(path, bytes!, { temp, exclusive: expected === null, beforePublish() {
    if (checksum(path, true) !== expected) throw new Error(changed)
  } })
}

function save(ctx: MergeContext, journal: MergeJournal, beforePublish?: () => void): void {
  writeFile(ctx.file, JSON.stringify(journal, null, 2) + '\n', { beforePublish })
  if (ctx.mirror) {
    try { writeJSON(localFile(dirname(ctx.mirror), basename(ctx.mirror)), journal) }
    catch { /* The authoritative journal was published above. */ }
  }
}

function candidateManifest(journal: MergeJournal, before: Manifest): Manifest {
  const expected = { ...before }
  for (const op of journal.operations) {
    if (op.scope === 'team') continue
    if (op.after === null) delete expected[op.file]
    else expected[op.file] = op.after
  }
  return expected
}

function checkCandidate(ctx: MergeContext, expected: Manifest): void {
  const drift = differences(expected, inventory(ctx.fix, true))
  if (drift.length) throw new Error('关口期间修订副本有变化 · ' + drift.join('、'))
}

function commitChecked(ctx: MergeContext, journal: MergeJournal, before: Manifest): void {
  const expected = candidateManifest(journal, before)
  if (differences(expected, inventory(ctx.world)).length) throw new Error(changed)
  save(ctx, { ...journal, phase: 'committed' }, () => {
    if (differences(before, inventory(ctx.play, true)).length) throw new Error('冻结的快照被改动')
    checkCandidate(ctx, expected)
    if (journal.teamChecks) {
      if (differences(journal.teamChecks, installedChecks(ctx.team)).length) throw new Error(changed)
    } else if (journal.operations.some(op => op.scope === 'team' && checksum(target(ctx, op)) !== op.after)) throw new Error(changed)
    if (differences(expected, inventory(ctx.world)).length) throw new Error(changed)
    ctx.signal.throwIfAborted()
  })
  journal.phase = 'committed'
}

function originalFile(ctx: MergeContext, op: MergeOperation): string {
  return localFile(dirname(ctx.file), 'merge-originals/' + op.before)
}

function tempPath(ctx: MergeContext, op: MergeOperation): string | undefined {
  if (!op.tempId) return undefined
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(op.tempId)) throw new Error('合并临时文件名无效')
  return localFile(op.scope === 'team' ? ctx.team : ctx.world, `${op.file}.${op.tempId}.tmp`)
}

function startWrite(ctx: MergeContext, journal: MergeJournal, op: MergeOperation, restoring: boolean): string | undefined {
  op.state = restoring ? 'restoring' : 'applying'
  const content = restoring ? op.before : op.after
  if (content !== null && content !== directoryEntry) op.tempId = randomUUID()
  save(ctx, journal)
  return tempPath(ctx, op)
}

export function retryableIO(error: unknown): boolean {
  return ['EPERM', 'EBUSY', 'EACCES', 'ETXTBSY', 'ENOSPC', 'EMFILE', 'ENFILE', 'EIO'].includes((error as NodeJS.ErrnoException)?.code ?? '')
}

export function recoverMerge(ctx: MergeContext, journal: MergeJournal, oldBase?: string | null, before?: Manifest): string[] {
  if (journal.phase === 'committed' || journal.phase === 'rolled-back') return []
  if (before && !ctx.signal.aborted && journal.phase === 'applying' && journal.operations.every(op => op.state === 'done')) {
    try {
      commitChecked(ctx, journal, before)
      return []
    } catch (error) { journal.reason = ctx.signal.aborted ? '中止' : (error as Error).message }
  }
  journal.reason ??= ctx.signal.aborted ? '中止' : '合并中断，已退回'
  journal.phase = 'rolling-back'
  save(ctx, journal)
  const errors: string[] = []
  let retry = false
  for (const op of [...journal.operations].reverse()) {
    if (op.state === 'pending' || op.state === 'restored') continue
    const label = op.scope === 'team' ? `队伍状态目录/${op.file}` : op.file
    try {
      const path = target(ctx, op)
      const temp = tempPath(ctx, op)
      if (temp && lstatSync(temp, { throwIfNoEntry: false })) unlinkSync(temp)
      delete op.tempId
      const current = checksum(path, op.before === directoryEntry || op.after === directoryEntry)
      if (current !== op.before) {
        if (current !== op.after) throw new Error('当前内容与合并前后均不一致，保留现状')
        // Only journals created before private backups existed need the legacy sources.
        const bytes = op.before === null || op.before === directoryEntry ? undefined : journal.originals ? readFileSync(originalFile(ctx, op))
          : op.scope === 'team' ? Buffer.from(oldBase ?? '') : readFileSync(source(ctx, 'play', op.file))
        apply(path, op.after, op.before, bytes, startWrite(ctx, journal, op, true))
      }
      delete op.tempId
      op.state = 'restored'
      save(ctx, journal)
    } catch (error) {
      if (retryableIO(error)) retry = true
      errors.push(`${label} · ${op.state} · ${String(error)}`)
    }
  }
  journal.phase = retry ? 'rolling-back' : errors.length ? 'error' : 'rolled-back'
  save(ctx, journal)
  return errors
}

export async function executeMerge(ctx: MergeContext, journal: MergeJournal, before: Manifest): Promise<void> {
  journal.originals = true
  save(ctx, journal)
  checkCandidate(ctx, candidateManifest(journal, before))
  if (journal.teamChecks) {
    const prior = { ...journal.teamChecks }
    for (const op of [...journal.operations].reverse().filter(op => op.scope === 'team')) {
      if (op.before === null) delete prior[op.file]
      else prior[op.file] = op.before
    }
    if (differences(prior, installedChecks(ctx.team)).length) throw new Error(changed)
  }
  // All replaced/deleted originals are durable before the first world or team write.
  for (const op of journal.operations) {
    if (op.scope === 'team' && op.before === null && journal.teamChecks) continue
    const path = target(ctx, op)
    if (checksum(path, op.before === directoryEntry) !== op.before) throw new Error(changed)
    if (op.before !== null && op.before !== directoryEntry) {
      const bytes = readFileSync(path)
      if (hash(bytes) !== op.before) throw new Error(changed)
      const backup = originalFile(ctx, op)
      if (checksum(backup) !== op.before) writeFile(backup, bytes)
      if (checksum(backup) !== op.before) throw new Error('合并原件校验失败')
    }
    const root = op.scope === 'world' ? ctx.world : ctx.team
    const parent = op.file.replace(/\\/g, '/').split('/').slice(0, -1)
    for (let i = 1; i <= parent.length; i++) {
      const stat = lstatSync(localFile(root, parent.slice(0, i).join('/')), { throwIfNoEntry: false })
      if (stat && !stat.isDirectory()) throw new Error('合并文件与现有目录结构冲突')
    }
  }
  for (const [index, op] of journal.operations.entries()) {
    ctx.signal.throwIfAborted()
    const path = target(ctx, op)
    if (checksum(path, op.before === directoryEntry) !== op.before) throw new Error(changed)
    const bytes = op.after === null || op.after === directoryEntry ? undefined : readFileSync(source(ctx, 'fix', op.file))
    const temp = startWrite(ctx, journal, op, false)
    try { apply(path, op.before, op.after, bytes, temp) }
    catch (error) {
      // This operation has not replaced its target if the exclusive create or pre-write comparison failed.
      if ((error as NodeJS.ErrnoException).code === 'EEXIST' || (error as Error).message === changed) {
        op.state = 'pending'
        delete op.tempId
        save(ctx, journal)
        throw new Error(changed)
      }
      throw error
    }
    delete op.tempId
    op.state = 'done'
    save(ctx, journal)
    ctx.afterOperation?.(index)
    await setImmediate()
  }
  ctx.signal.throwIfAborted()
  commitChecked(ctx, journal, before)
}
