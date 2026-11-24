import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { Workspace } from '@deepseek-ai/dsh-workspace'
import { rename, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import type { PoolModel } from '../team/pool.ts'
import type { PlaytestRequest } from '../team/types.ts'
import { benchOutput, hasPlayed, runBenchPlayer } from './bench_player.ts'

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

/** Open the assigned snapshot in experience mode, from the beginning. */
function playtestArgs(worldDir: string, args: string[]): string[] {
  const [command, ...options] = args
  if (command !== 'start') return args
  const seedAt = options.indexOf('--seed')
  const seed = seedAt === -1 ? [] : options.slice(seedAt, seedAt + 2)
  return ['start', '--world', worldDir, '--mode', 'experience', ...seed]
}

export async function runPlaytestPlayer(ctx: Context, request: PlaytestRequest, model: PoolModel, defaultEffort: string, executor?: import('@deepseek-ai/dsh-tools').ToolExecutor): Promise<void> {
  const { dir, worldDir, signal } = request
  let submitting = false
  let submitted = false
  const finalTool = defineTool({
    name: 'playtest_report', description: '写 report.md。', output: benchOutput,
    parameters: {
      text: { type: 'string', required: true },
      stuck: { type: 'boolean', description: '开局或途中走不下去时，设为 true。' },
    },
    async execute({ text, stuck }, exec) {
      const toolSignal = AbortSignal.any([signal, exec.signal])
      if (submitted || submitting) return '报告已提交。'
      if (!text.trim()) return '报告不能为空。'
      submitting = true
      try {
        if (!stuck && !await hasPlayed(join(dir, 'player'), toolSignal)) return '先在审查台实际试玩，再交报告。'
        const report = stuck ? `玩家走不下去了。\n\n${text}` : text
        const temporary = join(dir, 'report.tmp')
        await writeFile(temporary, report, { signal: toolSignal })
        toolSignal.throwIfAborted()
        await rename(temporary, join(dir, 'report.md'))
        submitted = true
        return '已写入 report.md。'
      } finally {
        submitting = false
      }
    },
  })
  await runBenchPlayer(ctx, {
    ...request, executor, title: '成员试玩', readRoot: worldDir, finalTool,
    benchArgs: args => playtestArgs(worldDir, args), submitted: () => submitted,
    async release(workspace, session) {
      try { await releasePlayer(ctx, workspace, session) }
      catch (error) { ctx.logger.warn('gamebot playtest: could not release %s: %s', dir, String(error)) }
    },
  }, defaultEffort, turn => turn(model))
}
