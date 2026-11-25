/*
 * 先在受限审查台重放支线入口，再启动独立玩家或直接退回。
 */
import type { Context } from '@deepseek-ai/cordis'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BranchReviewRequest } from '../team/types.ts'
import type { createFallback } from '../team/fallback.ts'
import type { PoolModel } from '../team/pool.ts'
import { hasPlayed, openPlayer, playerBench, runBenchPlayer } from './bench_player.ts'

export async function prepareBranchEntry(ctx: Context, request: BranchReviewRequest): Promise<boolean> {
  const { dir, signal } = request
  const world = join(dir, 'world')
  const player = join(dir, 'player')
  if (!request.startId) {
    await writeFile(join(dir, 'verdict.json'), JSON.stringify({
      pass: false, walkable: false, complete: false, rich: false,
      notes: '提交缺少入口起点，请登记后附 startId 再交。',
    }), { signal })
    return false
  }
  await request.prepare?.(dir, signal)
  const worker = playerBench(ctx, { dir: player, workspaceRoot: player, world, benchDir: request.benchDir, reads: [dir] })
  try {
    const failed = await openPlayer(worker, world, { startId: request.startId, mode: 'inspect' }, signal)
    if (failed) {
      await writeFile(join(dir, 'verdict.json'), JSON.stringify({
        pass: false, walkable: false, complete: false, rich: false,
        notes: failed,
      }), { signal })
      return false
    }
  } finally { await worker.close() }
  return true
}

export async function runBranchReviewer(
  ctx: Context, request: BranchReviewRequest, primary: PoolModel, defaultEffort: string,
  fallback: ReturnType<typeof createFallback>, executor?: import('@deepseek-ai/dsh-tools').ToolExecutor,
): Promise<void> {
  const { dir, signal } = request
  await runBenchPlayer(ctx, {
    ...request, executor, title: '支线试玩',
    async finish({ text, walkable, complete, rich }, toolSignal) {
      if (walkable === undefined || complete === undefined || rich === undefined) return '请填写 walkable、complete 和 rich。'
      const verdict = { pass: walkable && complete && rich, walkable, complete, rich, notes: text }
      if (!verdict.pass && !text.trim()) return '未通过时，意见不能为空。'
      if (!await hasPlayed(join(dir, 'player'), toolSignal)) return '先在审查台实际试玩，再交结论。'
      await writeFile(join(dir, 'verdict.json'), JSON.stringify(verdict, null, 2), { signal: toolSignal })
      return '已写入 verdict.json。'
    },
    // The player's limits live only on the running agent, so a finished session is archived: still readable, never resumed.
    async release(_workspace, session) {
      if (session === undefined) return
      try { await ctx.workspaceRegistry.archiveSession(session, { stopActivity: true }) }
      catch (error) { ctx.logger.warn('gamebot branch review: could not archive %s: %s', String(session), String(error)) }
    },
  }, defaultEffort, turn => fallback.call(primary, turn, signal))
}
