import { createHash, randomUUID } from 'node:crypto'
import { linkSync, lstatSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { setImmediate } from 'node:timers/promises'
import { differences, inventory, localFile, writeFile, writeJSON, type Manifest } from './files.ts'

const hash = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex')
const changed = '审查期间工作目录有变化'

export interface MergeOperation {
  scope: 'world' | 'team'
  file: string
  kind: '新增' | '替换' | '删除'
  before: string | null
  after: string | null
  state: 'pending' | 'applying' | 'done' | 'restoring' | 'restored'
}

export interface MergeJournal {
  phase: 'applying' | 'committed' | 'rolling-back' | 'rolled-back' | 'error'
  reason?: string
  operations: MergeOperation[]
}

export interface MergeContext {
  world: string; team: string; play: string; fix: string
  file: string; mirror?: string; signal: AbortSignal
  afterOperation?(index: number): void
}

function checksum(path: string): string | null {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat) return null
  if (!stat.isFile()) throw new Error('目标不是普通文件')
  return hash(readFileSync(path))
}

function operation(scope: MergeOperation['scope'], file: string, before: string | null, after: string | null): MergeOperation {
  return { scope, file, before, after, kind: before === null ? '新增' : after === null ? '删除' : '替换', state: 'pending' }
}

export function planMerge(before: Manifest, after: Manifest, oldBase?: string | null): MergeJournal {
  const names = differences(before, after)
  const operations = [
    ...names.filter(name => !Object.hasOwn(after, name)),
    ...names.filter(name => Object.hasOwn(after, name)),
  ].map(name => operation('world', name, before[name] ?? null, after[name] ?? null))
  if (oldBase !== undefined && names.includes('checks/base.mjs')) {
    operations.push(operation('team', 'checks/base.mjs', oldBase === null ? null : hash(oldBase), after['checks/base.mjs']!))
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

// Publish a complete new file atomically, without replacing a name someone else acquired.
export function publishNew(path: string, bytes: string | Buffer): void {
  mkdirSync(dirname(path), { recursive: true })
  const temp = path + '.' + randomUUID() + '.tmp'
  writeFileSync(temp, bytes, { flag: 'wx', flush: true })
  try { linkSync(temp, path) } finally { unlinkSync(temp) }
}

function apply(path: string, expected: string | null, next: string | null, bytes?: Buffer): void {
  if (next !== null && (!bytes || hash(bytes) !== next)) throw new Error('合并来源校验失败')
  if (checksum(path) !== expected) throw new Error(changed)
  if (next === null) unlinkSync(path)
  else if (expected === null) publishNew(path, bytes!)
  else writeFile(path, bytes!, () => { if (checksum(path) !== expected) throw new Error(changed) })
}

function save(ctx: MergeContext, journal: MergeJournal): void {
  writeJSON(ctx.file, journal)
  if (ctx.mirror) {
    try { writeJSON(localFile(dirname(ctx.mirror), basename(ctx.mirror)), journal) }
    catch { /* The authoritative journal was published above. */ }
  }
}

function checkResult(ctx: MergeContext, journal: MergeJournal, before: Manifest): void {
  const expected = { ...before }
  for (const op of journal.operations) {
    if (op.scope === 'team') {
      if (checksum(target(ctx, op)) !== op.after) throw new Error(changed)
    } else if (op.after === null) delete expected[op.file]
    else expected[op.file] = op.after
  }
  if (differences(expected, inventory(ctx.world)).length) throw new Error(changed)
}

export function recoverMerge(ctx: MergeContext, journal: MergeJournal, oldBase?: string | null, before?: Manifest): string[] {
  if (journal.phase === 'committed' || journal.phase === 'rolled-back') return []
  if (before && !ctx.signal.aborted && journal.phase === 'applying' && journal.operations.every(op => op.state === 'done')) {
    try {
      checkResult(ctx, journal, before)
      journal.phase = 'committed'
      save(ctx, journal)
      return []
    } catch (error) { journal.reason = (error as Error).message }
  }
  journal.reason ??= ctx.signal.aborted ? '中止' : '合并中断，已退回'
  journal.phase = 'rolling-back'
  save(ctx, journal)
  const errors: string[] = []
  for (const op of [...journal.operations].reverse()) {
    if (op.state === 'pending' || op.state === 'restored') continue
    const label = op.scope === 'team' ? `队伍状态目录/${op.file}` : op.file
    try {
      const path = target(ctx, op)
      const current = checksum(path)
      if (current !== op.before) {
        if (current !== op.after) throw new Error('当前内容与合并前后均不一致，保留现状')
        const bytes = op.before === null ? undefined : op.scope === 'team'
          ? Buffer.from(oldBase ?? '') : readFileSync(source(ctx, 'play', op.file))
        op.state = 'restoring'
        save(ctx, journal)
        apply(path, op.after, op.before, bytes)
      }
      op.state = 'restored'
      save(ctx, journal)
    } catch (error) { errors.push(`${label} · ${op.state} · ${String(error)}`) }
  }
  journal.phase = errors.length ? 'error' : 'rolled-back'
  save(ctx, journal)
  return errors
}

export async function executeMerge(ctx: MergeContext, journal: MergeJournal, before: Manifest): Promise<void> {
  save(ctx, journal)
  // Validate all targets before the first write, including paths required to remain directories.
  for (const op of journal.operations) {
    const path = target(ctx, op)
    if (checksum(path) !== op.before) throw new Error(changed)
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
    if (checksum(path) !== op.before) throw new Error(changed)
    const bytes = op.after === null ? undefined : readFileSync(source(ctx, 'fix', op.file))
    op.state = 'applying'
    save(ctx, journal)
    try { apply(path, op.before, op.after, bytes) }
    catch (error) {
      // This operation has not replaced its target if the exclusive create or pre-write comparison failed.
      if ((error as NodeJS.ErrnoException).code === 'EEXIST' || (error as Error).message === changed) {
        op.state = 'pending'
        save(ctx, journal)
        throw new Error(changed)
      }
      throw error
    }
    op.state = 'done'
    save(ctx, journal)
    ctx.afterOperation?.(index)
    await setImmediate()
  }
  ctx.signal.throwIfAborted()
  checkResult(ctx, journal, before)
  journal.phase = 'committed'
  save(ctx, journal)
}
