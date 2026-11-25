/*
 * 把共用玩家结论转成成员试玩报告，并清理一次性工作区。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session'
import type { Workspace } from '@deepseek-ai/dsh-workspace'
import { rename, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import type { PoolModel } from '../team/pool.ts'
import type { PlaytestRequest } from '../team/types.ts'
import { hasPlayed, runBenchPlayer } from './bench_player.ts'

async function releasePlayer(ctx: Context, workspace: Workspace, session?: SessionId): Promise<void> {
  const sessions = new Set(workspace.sessionIds)
  if (session !== undefined) sessions.add(session)
  for (const id of sessions) await ctx.workspaceRegistry.archiveSession(id, { stopActivity: true })
  await ctx.workspaceRegistry.delete(workspace.id)
}

export async function cleanupPlaytest(ctx: Context, attemptDir: string): Promise<void> {
  const players = join(attemptDir, 'players')
  for (const workspace of ctx.workspaceRegistry.list()) {
    if (/^[1-9]\d*$/.test(relative(players, workspace.path))) await releasePlayer(ctx, workspace)
  }
}

export async function runPlaytestPlayer(ctx: Context, request: PlaytestRequest, model: PoolModel, defaultEffort: string, executor?: import('@deepseek-ai/dsh-tools').ToolExecutor): Promise<void> {
  const { dir, worldDir, signal } = request
  let submitting = false
  let submitted = false
  const report = join(dir, 'report.md')
  await runBenchPlayer(ctx, {
    ...request, executor, title: '成员试玩', readRoot: worldDir,
    opening: request.startId ? { startId: request.startId, mode: 'experience' } : { seed: 1, mode: 'experience' },
    async openingFailed(text) { await writeFile(report, text, { signal }) },
    submitted: () => submitted,
    async finish({ text, stuck }, toolSignal) {
      if (submitted || submitting) return '报告已提交。'
      if (!text.trim()) return '报告不能为空。'
      submitting = true
      try {
        if (!stuck && !await hasPlayed(join(dir, 'player'), toolSignal)) return '先在审查台实际试玩，再交报告。'
        const content = stuck ? `玩家走不下去了。\n\n${text}` : text
        const temporary = join(dir, 'report.tmp')
        await writeFile(temporary, content, { signal: toolSignal })
        toolSignal.throwIfAborted()
        await rename(temporary, report)
        submitted = true
        return '已写入 report.md。'
      } finally {
        submitting = false
      }
    },
    async release(workspace, session) {
      try { await releasePlayer(ctx, workspace, session) }
      catch (error) { ctx.logger.warn('gamebot playtest: could not release %s: %s', dir, String(error)) }
    },
  }, defaultEffort, turn => turn(model))
}
