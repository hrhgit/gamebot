/*
 * 成员试玩从冻结快照自由审读，提交一次性报告。
 */
import type { Context } from '@deepseek-ai/cordis'
import { rename, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import type { PoolModel } from '../team/pool.ts'
import type { PlaytestRequest } from '../team/types.ts'
import { runFreeReader } from './free_reader.ts'
import { parseHard } from '../team/reader_verdict.ts'
import { verifyRoutes } from './branch_reviewer.ts'

export async function cleanupPlaytest(ctx: Context, attemptDir: string): Promise<void> {
  const players = join(attemptDir, 'players')
  for (const workspace of ctx.workspaceRegistry.list()) {
    if (!/^[1-9]\d*(?:[/\\]scratch)?$/.test(relative(players, workspace.path))) continue
    for (const id of workspace.sessionIds) await ctx.workspaceRegistry.archiveSession(id, { stopActivity: true })
    await ctx.workspaceRegistry.delete(workspace.id)
  }
}

export async function runPlaytestPlayer(ctx: Context, request: PlaytestRequest, model: PoolModel, defaultEffort: string, executor?: import('@deepseek-ai/dsh-tools').ToolExecutor): Promise<void> {
  const { dir, worldDir } = request
  const scratch = join(dir, 'scratch')
  let submitted = false
  await runFreeReader(ctx, {
    ...request, executor, title: '成员试玩', world: worldDir,
    async finish({ text, hard = [] }, signal) {
      if (submitted) return '报告已提交。'
      if (!text.trim()) return '报告不能为空。'
      const issues = parseHard(hard)
      if (issues.length) {
        const checks = await verifyRoutes(ctx, worldDir, scratch, issues.map(({ route, action }) => ({ route, action })), signal)
        const invalid = checks.find(row => 'error' in row)
        if (invalid && 'error' in invalid) return `硬伤路线不能重放：${invalid.error}`
      }
      const content = [text, ...issues.map(issue => `${issue.text}\n走法 ${JSON.stringify(issue.route)}\n动作 ${JSON.stringify(issue.action)}\n预期 ${issue.expected}\n实际 ${issue.observed}`)].join('\n\n')
      const temporary = join(dir, 'report.tmp')
      await writeFile(temporary, content, { signal })
      signal.throwIfAborted()
      await rename(temporary, join(dir, 'report.md'))
      submitted = true
      return '已提交报告。'
    },
  }, defaultEffort, turn => turn(model))
}
