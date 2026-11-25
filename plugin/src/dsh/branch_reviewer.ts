import type { Context } from '@deepseek-ai/cordis'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BranchReviewRequest } from '../team/types.ts'
import type { createFallback } from '../team/fallback.ts'
import type { PoolModel } from '../team/pool.ts'
import { hasPlayed, runBenchPlayer } from './bench_player.ts'
import type { BenchFinalTool } from './player_tools.ts'

export async function runBranchReviewer(
  ctx: Context, request: BranchReviewRequest, primary: PoolModel, defaultEffort: string,
  fallback: ReturnType<typeof createFallback>, executor?: import('@deepseek-ai/dsh-tools').ToolExecutor,
): Promise<void> {
  const { dir, signal } = request
  const finalTool: BenchFinalTool = {
    name: 'branch_verdict',
    async execute(verdict, callSignal) {
      if (verdict.pass !== (verdict.walkable && verdict.complete && verdict.rich)) return '三项都成立时，pass 才能为 true。'
      if (!verdict.pass && !verdict.notes.trim()) return '没走通的结论要写清楚意见，notes 不能为空。'
      const toolSignal = AbortSignal.any([signal, callSignal])
      if (!await hasPlayed(join(dir, 'player'), toolSignal)) return '先在审查台实际试玩，再交结论。'
      await writeFile(join(dir, 'verdict.json'), JSON.stringify(verdict, null, 2), { signal: toolSignal })
      return '已写入 verdict.json。'
    },
  }
  await runBenchPlayer(ctx, {
    ...request, executor, title: '支线试玩', finalTool,
    // The player's limits live only on the running agent, so a finished session is archived: still readable, never resumed.
    async release(_workspace, session) {
      if (session === undefined) return
      try { await ctx.workspaceRegistry.archiveSession(session, { stopActivity: true }) }
      catch (error) { ctx.logger.warn('gamebot branch review: could not archive %s: %s', String(session), String(error)) }
    },
  }, defaultEffort, turn => fallback.call(primary, turn, signal))
}
