import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { ReasoningEffortId, createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { setApprovalPolicy } from '@deepseek-ai/dsh-user-approval'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { lineOf, show } from '../team/activity.ts'
import type { BranchReviewRequest } from '../team/types.ts'
import type { createFallback } from '../team/fallback.ts'
import type { PoolModel } from '../team/pool.ts'
import { sandboxedChecks } from './check_runner.ts'

// dsh-sandbox-policy owns this durable event and is mounted by dsh.
declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    'sandbox/mode': { mode: 'read-only' | 'workspace-write' | 'danger-full-access'; source?: 'delegation' }
  }
}

const output = {
  schema: { type: 'string' },
  render: (_args: unknown, text: string) => [{ type: 'text' as const, text }],
} as const

function playTurn(ctx: Context, agent: Agent, prompt: string, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    let failure: unknown
    const onAbort = () => agent.cancel({ kind: 'user' })
    function finish(error?: unknown) {
      offStatus()
      offError()
      offDisposed()
      signal.removeEventListener('abort', onAbort)
      if (signal.aborted) reject(signal.reason)
      else if (error !== undefined) reject(error)
      else resolve()
    }
    const offStatus = ctx.on('agent/status', event => {
      if (event.agent === agent && event.status === 'idle') finish(failure)
    })
    const offError = ctx.on('agent/error', event => { if (event.agent === agent) failure = event.error })
    const offDisposed = ctx.on('agent/disposed', event => {
      if (event.agent === agent) finish(new Error('branch reviewer session closed'))
    })
    signal.addEventListener('abort', onAbort, { once: true })
    try {
      agent.steer(createUserMessage({ content: [{ type: 'text', text: prompt }], source: { kind: 'user' } }))
    } catch (error) {
      finish(error)
    }
  })
}

/** No general shell or file tools. The bench subprocess can only write in player/. */
export async function runBranchReviewer(
  ctx: Context, request: BranchReviewRequest, primary: PoolModel, defaultEffort: string,
  fallback: ReturnType<typeof createFallback>,
): Promise<void> {
  const { dir, benchDir, prompt, signal } = request
  signal.throwIfAborted()
  const workspace = await ctx.workspaceRegistry.create(dir, '支线试玩')
  signal.throwIfAborted()
  const { sessionId } = await ctx.sessionController.create({ workspaceId: workspace.id })
  signal.throwIfAborted()
  const resolved = await ctx.sessionController.resolveAgent(SessionId(String(sessionId)))
  if ('error' in resolved) throw new Error('branch reviewer session unavailable')
  const { agent } = resolved
  agent.session.append('sandbox/mode', { mode: 'read-only' })
  setApprovalPolicy(agent.session, 'never')
  agent.ctx.tools.restrict({ allow: [] })
  signal.throwIfAborted()

  const names = new Set(['branch_bench_help', 'branch_bench', 'branch_verdict'])
  const offGuard = agent.ctx.tools.guard(exec => names.has(exec.name) ? undefined : '这个工具在这里不可用。')
  const playerDir = join(dir, 'player')
  // The OS sandbox may grant a private temp directory. Node gives the bench
  // only the two read roots and the player write root, with no child processes.
  const run = sandboxedChecks(ctx, [
    '--permission', `--allow-fs-read=${dir}`, `--allow-fs-read=${benchDir}`, `--allow-fs-write=${playerDir}`,
  ])
  const offHelp = agent.ctx.tools.register(defineTool({
    name: 'branch_bench_help', description: '读取审查台的 README.md。', parameters: {}, output,
    async execute() { return readFile(join(benchDir, 'README.md'), { encoding: 'utf8', signal }) },
  }))
  const offBench = agent.ctx.tools.register(defineTool({
    name: 'branch_bench', description: '在 player/ 目录里运行 node bench.mjs。', output,
    parameters: { args: { type: 'array', items: { type: 'string' }, required: true, description: '传给 bench.mjs 的参数，每个参数单独写。例如 ["start", "--world", "../world"]。' } },
    async execute({ args }, exec) {
      const result = await run([join(benchDir, 'bench.mjs'), ...args], playerDir, 60_000, AbortSignal.any([signal, exec.signal]), false)
      return [result.stdout, result.stderr, result.timedOut ? '命令超时。' : `退出码 ${result.code}`, result.truncated ? '输出已截断。' : ''].filter(Boolean).join('\n')
    },
  }))
  const offVerdict = agent.ctx.tools.register(defineTool({
    name: 'branch_verdict', description: '把结论写到当前目录的 verdict.json。', output,
    parameters: {
      pass: { type: 'boolean', required: true }, walkable: { type: 'boolean', required: true },
      complete: { type: 'boolean', required: true }, rich: { type: 'boolean', required: true },
      notes: { type: 'string', required: true },
    },
    async execute(verdict, exec) {
      if (verdict.pass !== (verdict.walkable && verdict.complete && verdict.rich)) return '三项都成立时，pass 才能为 true。'
      if (!verdict.pass && !verdict.notes.trim()) return '没走通的结论要写清楚意见，notes 不能为空。'
      const toolSignal = AbortSignal.any([signal, exec.signal])
      const played: unknown = await readFile(join(playerDir, 'session.json'), { encoding: 'utf8', signal: toolSignal })
        .then(text => JSON.parse(text)).catch(() => null)
      toolSignal.throwIfAborted()
      if (!played || typeof played !== 'object' || !('steps' in played) || !Array.isArray(played.steps) || played.steps.length < 3) {
        return '先按说明开局并实际试玩，走出至少三步后再交结论。'
      }
      await writeFile(join(dir, 'verdict.json'), JSON.stringify(verdict, null, 2), { signal: toolSignal })
      return '已写入 verdict.json。'
    },
  }))
  const transcript: string[] = [`会话 ${sessionId}`, '', '任务', prompt, '', '会话记录']
  const offTranscript = ctx.on('session/event', (session, event) => {
    if (String(session.header.id) !== String(sessionId)) return
    const line = lineOf(event, false)
    if (line) transcript.push(show(line))
  })
  try {
    await fallback.call(primary, async route => {
      agent.model.select({ provider: route.provider, model: route.model, reasoningEffort: ReasoningEffortId(route.effort ?? defaultEffort) })
      await playTurn(ctx, agent, prompt, signal)
    }, signal)
  } finally {
    offTranscript()
    offHelp()
    offBench()
    offVerdict()
    offGuard()
    await writeFile(join(dir, 'transcript.txt'), `${transcript.join('\n')}\n`)
  }
}
