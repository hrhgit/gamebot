/*
 * 校验支线提交与结论，准备隔离快照并定义验收故障类型。
 */
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { copyFile, lstat, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { BRANCH_DESTINATIONS } from './prompts.ts'
import { readClassification, splitInvolves } from './branch_classification.ts'
import { isGeneratedCheckReport } from './checks.ts'
import type { BranchIssue, BranchResponse, BranchSubmission, BranchVerdict } from './types.ts'
import { proofEntry } from '../../seed/checks/lib/branch.mjs'
import { readOutlines } from '../../seed/checks/lib/outlines.mjs'
import { validPrecedent } from './precedents.ts'

export const validBranchStart = (id: string | undefined): id is string =>
  typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(id)

export class SnapshotChanged extends Error {
  constructor() { super('世界仍在改动，稍后重新取试玩快照。') }
}

export function cleanSubmission(input: BranchSubmission): BranchSubmission | undefined {
  const { destination } = input
  const entry = input.entry.trim()
  const { involves, classification: legacy } = splitInvolves(input.involves.trim())
  const hasFields = ['length', 'route', 'pacing', 'aftermath'].some(key => Object.hasOwn(input, key))
  const classification = hasFields ? readClassification(input) : legacy
  if (!classification) return
  const impact = input.impact?.trim()
  const startId = input.startId?.trim()
  if (!validBranchStart(startId) || !entry || !involves || !BRANCH_DESTINATIONS.includes(destination) ||
    (destination !== '独立' && !impact)) return
  return { startId, proofId: input.proofId?.trim(), blockId: input.blockId?.trim(), responses: input.responses,
    entry, destination, involves, ...classification, ...(destination !== '独立' ? { impact } : {}) }
}

export function validateBranchEvidence(world: string, author: string, submission: BranchSubmission): string | undefined {
  const missing = [!validBranchStart(submission.startId) && 'startId', !validBranchStart(submission.proofId) && 'proofId',
    !/^[a-z][a-z0-9_:-]{0,95}$/.test(submission.blockId ?? '') && 'blockId'].filter(Boolean)
  if (missing.length) return `缺少或无效的编号：${missing.join('、')}。可用 team_playtest 走查并导出路线。`
  const outline = readOutlines(world)
  if (!outline.blocks.some(block => block.id === submission.blockId && block.owner === author && block.kind === 'branch')) {
    return `提交者的大纲缺少支线块 ${submission.blockId}，请核对 blockId。`
  }
  try { proofEntry(world, submission.startId!, submission.proofId!) }
  catch (error) { return `实走记录未通过：${error instanceof Error ? error.message : String(error)}。可先用 team_playtest 走查。` }
}

export const isRequired = (issue: BranchIssue) => issue.kind === 'hard' && issue.required
export class BranchContentError extends Error {}
export class BranchReviewUnavailable extends Error {}
export class BranchPreflightUnavailable extends BranchReviewUnavailable {}
export const isBranchResponse = (value: unknown): value is BranchResponse => {
  const row = value as Partial<BranchResponse> | undefined
  return !!row && typeof row.text === 'string' && !!row.text.trim() && (row.startId === undefined || validBranchStart(row.startId)) &&
    (row.dispute === undefined || typeof row.dispute === 'boolean')
}

export function advisoryOnly(verdict: BranchVerdict): BranchVerdict {
  return verdict.issues ? { ...verdict, issues: verdict.issues.map(issue => ({ ...issue, required: isRequired(issue) })) } : verdict
}

export const hardReturn = (verdict: BranchVerdict) => !verdict.pass && !verdict.routesFailed &&
  (verdict.entryFailed || !verdict.walkable || !verdict.complete || verdict.issues?.some(isRequired))

export function remainingBranchIssues(previous: readonly BranchIssue[], resolved: readonly string[] = []) {
  const required = previous.filter(isRequired)
  if (resolved.some(id => !required.some(issue => issue.id === id))) return undefined
  return required.filter(issue => !resolved.includes(issue.id))
}

/** Keep incomplete evidence, freeing the numbered directory for the next run of the same attempt. */
export async function archiveIncompleteReview(dir: string, cleanup = false): Promise<void> {
  const info = await lstat(dir)
  if (!info.isDirectory() || await realpath(dir) !== join(await realpath(dirname(dir)), basename(dir))) {
    throw new Error('验收目录必须是普通目录')
  }
  if (cleanup) await cleanupBranchWorkspace(dir)
  await rename(dir, `${dir}.interrupted-${randomUUID()}`)
}

/** Remove only a named regular child of the canonical, plugin-owned directory. */
export async function removeReviewTree(parent: string, name: 'world' | 'play' | 'scratch' | 'player'): Promise<void> {
  const root = resolve(parent)
  const target = join(root, name)
  try {
    const info = await lstat(target)
    if (!info.isDirectory() || await realpath(root) !== root || await realpath(target) !== target)
      throw new Error(`拒绝清理重定向的审读目录 ${target}`)
    await rm(target, { recursive: true, force: true, maxRetries: 3 })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}

export async function cleanupBranchWorkspace(dir: string): Promise<void> {
  await removeReviewTree(dir, 'world')
  await removeReviewTree(dir, 'scratch')
  for (const role of ['arbiter', 'arbiter-retry']) await removeReviewTree(join(dir, role), 'scratch')
  const disputes = join(dir, 'disputes')
  const entries = await readdir(disputes, { withFileTypes: true }).catch(error => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  })
  for (const entry of entries) if (entry.isDirectory()) await removeReviewTree(join(disputes, entry.name), 'scratch')
}

export async function prepareBranchReview(dir: string, workDir: string, teamDir: string, signal: AbortSignal): Promise<void> {
  await mkdir(dir)
  await copyWorldSnapshot(dir, workDir, teamDir, signal)
  signal.throwIfAborted()
}

/** Copy regular files only. Directory links must not lead back into the live game or state. */
export async function copyWorldSnapshot(dir: string, workDir: string, teamDir: string, signal: AbortSignal, folder: 'world' | 'play' = 'world'): Promise<string> {
  const root = await realpath(workDir)
  const state = await realpath(teamDir)
  if (root === state) throw new Error('world and team state share a directory')
  const destination = await realpath(dir)
  const world = join(destination, folder)
  const absent = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT'

  // Enumerate and exclude the same paths for fingerprinting and copying.
  async function visit(sourceRoot: string, folder: string, handle: (path: string, isDirectory: boolean) => Promise<void>): Promise<void> {
    const entries = await readdir(join(sourceRoot, folder)).catch(error => { if (absent(error)) return []; throw error })
    for (const name of entries.sort()) {
      signal.throwIfAborted()
      const path = folder ? `${folder}/${name}` : name
      const source = join(sourceRoot, path)
      if (source === state || source === join(state, 'branch-reviews') || source === destination || ['data/light', 'records/reviews'].includes(path.toLowerCase())
        || ['node_modules', '.git', '.team'].includes(name.toLowerCase())) continue
      try {
        const stat = await lstat(source)
        if (stat.isDirectory()) {
          await handle(path, true)
          await visit(sourceRoot, path, handle)
        } else if (stat.isFile() && !isGeneratedCheckReport(path)) await handle(path, false)
      } catch (error) { if (!absent(error)) throw error }
    }
  }

  async function fingerprint(sourceRoot: string): Promise<string> {
    const hash = createHash('sha256')
    await visit(sourceRoot, '', async (path, isDirectory) => {
      if (isDirectory) { hash.update(JSON.stringify(['dir', path])); return }
      const contents = createHash('sha256')
      for await (const chunk of createReadStream(join(sourceRoot, path), { signal })) contents.update(chunk)
      hash.update(JSON.stringify(['file', path, contents.digest('hex')]))
    })
    return hash.digest('hex')
  }

  for (let attempt = 1; attempt <= 3; attempt++) {
    signal.throwIfAborted()
    const before = await fingerprint(root)
    const capturedAt = new Date().toISOString()
    await mkdir(world)
    await visit(root, '', async (path, isDirectory) => {
      const target = join(world, path)
      if (isDirectory) await mkdir(target)
      else await copyFile(join(root, path), target)
    })
    const after = await fingerprint(root)
    // Check the live tree as soon as copying finishes. Verifying the frozen copy
    // afterward does not require the live tree to stay quiet any longer.
    const consistent = before === after && before === await fingerprint(world)
    signal.throwIfAborted()
    if (consistent || attempt === 3) {
      await writeFile(join(destination, 'snapshot.json'), JSON.stringify({
        attempts: attempt,
        consistent,
        ...(!consistent ? { note: '副本不一致，等待重试。' } : {}),
      }, null, 2))
      if (consistent) return capturedAt
    }
    const target = await realpath(world)
    if (target !== world || dirname(target) !== destination) throw new Error('branch snapshot is outside the attempt directory')
    await rm(target, { recursive: true })
  }
  throw new SnapshotChanged()
}

export async function readVerdict(dir: string): Promise<BranchVerdict> {
  const verdict = JSON.parse(await readFile(join(dir, 'verdict.json'), 'utf8')) as BranchVerdict
  const { pass, walkable, complete, rich, notes } = verdict
  if (![pass, walkable, complete, rich].every(value => typeof value === 'boolean')
    || typeof notes !== 'string' || (!pass && !notes.trim()) ||
    (verdict.ruling !== undefined && (!['pass', 'trim', 'hard'].includes(verdict.ruling) || pass !== (verdict.ruling !== 'hard'))) ||
    (verdict.issues === undefined && pass !== (walkable && complete && rich)) ||
    (verdict.issues !== undefined && (!Array.isArray(verdict.issues) ||
      !verdict.issues.every(row => typeof row?.id === 'string' && ['hard', 'advice'].includes(row.kind)
        && typeof row.required === 'boolean' && typeof row.text === 'string') ||
      (pass || verdict.entryFailed !== true && verdict.routesFailed !== true) && pass === verdict.issues.some(issue => issue.required))) ) {
    throw new Error('invalid branch verdict')
  }
  const checked = advisoryOnly({ pass, walkable, complete, rich, notes, ...(verdict.issues && { issues: verdict.issues }),
    ...(verdict.ruling && { ruling: verdict.ruling }), ...(!pass && verdict.entryFailed === true && { entryFailed: true as const }),
    ...(!pass && verdict.routesFailed === true && { routesFailed: true as const }),
    ...(Array.isArray(verdict.missingRoutes) && verdict.missingRoutes.every(id => typeof id === 'string') && { missingRoutes: verdict.missingRoutes }),
    ...(Array.isArray(verdict.resolved) && verdict.resolved.every(id => typeof id === 'string') && { resolved: verdict.resolved }) })
  for (const key of ['observation', 'effectEvidence'] as const) {
    const entry = verdict[key]
    if (typeof entry?.text === 'string' && entry.text.trim() &&
        Number.isInteger(entry.route?.seed) && Array.isArray(entry.route.actions) && entry.route.actions.length) checked[key] = entry
  }
  if (verdict.resolvedEvidence && typeof verdict.resolvedEvidence === 'object' && !Array.isArray(verdict.resolvedEvidence)) {
    checked.resolvedEvidence = Object.fromEntries(Object.entries(verdict.resolvedEvidence)
      .filter(([id, text]) => checked.resolved?.includes(id) && typeof text === 'string' && text.trim()))
  }
  if (validPrecedent(verdict.precedent)) checked.precedent = verdict.precedent
  for (const key of ['basis', 'observations'] as const) {
    if (Array.isArray(verdict[key]) && verdict[key].every(line => typeof line === 'string')) checked[key] = verdict[key]
  }
  if (!pass && !checked.routesFailed && !hardReturn(checked)) throw new Error('只有建议意见的旧结论需重新验收')
  return checked
}
