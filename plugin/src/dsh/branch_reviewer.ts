import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BranchReviewRequest } from '../team/types.ts'
import type { createFallback } from '../team/fallback.ts'
import type { PoolModel } from '../team/pool.ts'
import { benchOutput, hasPlayed, runBenchPlayer } from './bench_player.ts'

export async function runBranchReviewer(
  ctx: Context, request: BranchReviewRequest, primary: PoolModel, defaultEffort: string,
  fallback: ReturnType<typeof createFallback>, executor?: import('@deepseek-ai/dsh-tools').ToolExecutor,
): Promise<void> {
  const { dir, signal } = request
  const finalTool = defineTool({
    name: 'branch_verdict', description: '把结论写到当前目录的 verdict.json。', output: benchOutput,
    parameters: {
      pass: { type: 'boolean', required: true }, walkable: { type: 'boolean', required: true },
      complete: { type: 'boolean', required: true }, rich: { type: 'boolean', required: true },
      notes: { type: 'string', required: true },
    },
    async execute(verdict, exec) {
      if (verdict.pass !== (verdict.walkable && verdict.complete && verdict.rich)) return '三项都成立时，pass 才能为 true。'
      if (!verdict.pass && !verdict.notes.trim()) return '没走通的结论要写清楚意见，notes 不能为空。'
      const toolSignal = AbortSignal.any([signal, exec.signal])
      if (!await hasPlayed(join(dir, 'player'), toolSignal)) return '先在审查台实际试玩，再交结论。'
      await writeFile(join(dir, 'verdict.json'), JSON.stringify(verdict, null, 2), { signal: toolSignal })
      return '已写入 verdict.json。'
    },
  })
  await runBenchPlayer(ctx, { ...request, executor, title: '支线试玩', finalTool }, defaultEffort,
    turn => fallback.call(primary, turn, signal))
}
