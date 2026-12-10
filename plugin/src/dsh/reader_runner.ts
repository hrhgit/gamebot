/*
 * 只监测插件创建的审读会话，并通过受限 Node 子进程探测 runner。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { sandboxedChecks } from './check_runner.ts'
import { runnerFailure, RunnerHealth, type RunnerFailure } from '../review/runner_health.ts'

const health = new WeakMap<Context, RunnerHealth>()
export function readerRunner(ctx: Context): RunnerHealth {
  let runner = health.get(ctx)
  if (!runner) health.set(ctx, runner = new RunnerHealth())
  return runner
}

export const probeReaderRunner = (ctx: Context, cwd: string) => async (signal: AbortSignal): Promise<void> => {
  const result = await sandboxedChecks(ctx)(['-e', 'process.stdout.write("ok")'], cwd, 8000, signal, false)
  if (result.code !== 0 || result.stdout !== 'ok') throw new Error(result.stderr || String(result.code))
}

export function watchReaderRunner(ctx: Context, agent: Agent, fail: (fault: RunnerFailure) => void): () => void {
  const runner = readerRunner(ctx)
  return agent.ctx.on('tools/execute', async (exec, next) => {
    if (exec.agent !== agent) return next()
    try {
      const result = await next()
      if (result.isError) {
        const details = result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n')
        const fault = runner.mark(details) ?? runner.mark(result.error)
        if (fault) fail(fault)
      }
      return result
    } catch (error) {
      const fault = runner.mark(error)
      if (fault) fail(fault)
      throw error
    }
  }, { prepend: true }) ?? (() => {})
}

export function checkReaderRunnerResult<T extends { code: number | null; stderr: string }>(result: T): T {
  if (result.code !== 0) {
    const fault = runnerFailure(result.stderr + ' (退出码 ' + result.code + ')')
    if (fault) throw fault
  }
  return result
}
