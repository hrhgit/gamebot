/*
 * 在宿主沙箱中校验公开接口，并传递预检错误分类。
 */
import type { Context } from '@deepseek-ai/cordis'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import { sandboxedChecks } from './check_runner.ts'
import { checkReaderRunnerResult } from './reader_runner.ts'
import { BranchContentError, BranchPreflightUnavailable } from '../team/branch_review.ts'
import type { EvidenceCheck, EvidenceInput } from '../team/reader_verdict.ts'

export const SEED_DIR = fileURLToPath(new URL(import.meta.url.endsWith('.ts') ? '../../seed/' : '../seed/', import.meta.url))
export const KIT_HOST = join(SEED_DIR, 'checks/kit/host.mjs')
export type RouteInput = EvidenceInput
export type RouteCheck = EvidenceCheck

export async function runReviewKit<T>(ctx: Context, world: string, scratch: string, command: string, input: unknown, signal: AbortSignal): Promise<T> {
  const file = join(dirname(scratch), `.kit-${randomUUID()}.json`)
  await writeFile(file, JSON.stringify(input), { flag: 'wx', signal })
  const run = sandboxedChecks(ctx, ['--permission', `--allow-fs-read=${SEED_DIR}`, `--allow-fs-read=${world}`, `--allow-fs-read=${file}`],
    { workspaceRoot: scratch, outputLimit: 2 * 1024 * 1024 })
  const result = await run([KIT_HOST, command, world, '@' + file], scratch, 120_000, signal, false)
    .catch(error => { throw new BranchPreflightUnavailable(error instanceof Error ? error.message : String(error), { cause: error }) })
    .finally(() => rm(file, { force: true }))
  checkReaderRunnerResult(result)
  signal.throwIfAborted()
  if (result.code === 4 && !result.timedOut && !result.truncated) throw Object.assign(new Error(result.stderr.trim()), { entryFailed: true })
  if (command === 'preflight' && result.code === 5 && !result.timedOut && !result.truncated)
    throw new BranchContentError(result.stderr.trim())
  if (result.code !== 0 || result.timedOut || result.truncated)
    throw new BranchPreflightUnavailable(result.stderr.trim() || '公开接口检查未完成，可重跑。')
  try { return JSON.parse(result.stdout) as T }
  catch { throw new BranchPreflightUnavailable('公开接口检查未返回有效结果。') }
}
