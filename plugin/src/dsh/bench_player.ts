import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { ReasoningEffortId, createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import { setApprovalPolicy } from '@deepseek-ai/dsh-user-approval'
import type { Workspace } from '@deepseek-ai/dsh-workspace'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { lineOf, show } from '../team/activity.ts'
import type { PoolModel } from '../team/pool.ts'
import { sandboxedChecks } from './check_runner.ts'

// dsh-sandbox-policy owns this durable event and is mounted by dsh.
declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    'sandbox/mode': { mode: 'read-only' | 'workspace-write' | 'danger-full-access'; source?: 'delegation' }
  }
}

export const benchOutput = {
  schema: { type: 'string' },
  render: (_args: unknown, text: string) => [{ type: 'text' as const, text }],
} as const

export async function playedSteps(playerDir: string, signal: AbortSignal): Promise<number> {
  const played: unknown = await readFile(join(playerDir, 'session.json'), { encoding: 'utf8', signal })
    .then(text => JSON.parse(text)).catch(() => null)
  signal.throwIfAborted()
  return played && typeof played === 'object' && 'steps' in played && Array.isArray(played.steps) ? played.steps.length : 0
}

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
      if (event.agent === agent) finish(new Error('bench player session closed'))
    })
    signal.addEventListener('abort', onAbort, { once: true })
    try {
      agent.steer(createUserMessage({ content: [{ type: 'text', text: prompt }], source: { kind: 'user' } }))
    } catch (error) {
      finish(error)
    }
  })
}

interface BenchPlayer {
  dir: string
  benchDir: string
  prompt: string
  signal: AbortSignal
  title: string
  prepare?(dir: string, signal: AbortSignal): Promise<void>
  readRoot?: string
  benchArgs?(args: string[]): string[]
  submitted?(): boolean
  release?(workspace: Workspace, session?: SessionId): Promise<void>
  finalTool: ToolDefinition
}

/** Share the restricted bench session and transcript handling across both kinds of player. */
export async function runBenchPlayer(
  ctx: Context, request: BenchPlayer, defaultEffort: string,
  invoke: (turn: (route: PoolModel) => Promise<void>) => Promise<void>,
): Promise<void> {
  const { dir, signal } = request
  signal.throwIfAborted()
  await request.prepare?.(dir, signal)
  const workspace = await ctx.workspaceRegistry.create(dir, request.title)
  let sessionId: SessionId | undefined
  try {
    signal.throwIfAborted()
    const session = await ctx.sessionController.create({ workspaceId: workspace.id })
    sessionId = SessionId(String(session.sessionId))
    await runBenchSession(ctx, request, sessionId, defaultEffort, invoke)
  } finally {
    await request.release?.(workspace, sessionId)
  }
}

async function runBenchSession(
  ctx: Context, request: BenchPlayer, sessionId: SessionId, defaultEffort: string,
  invoke: (turn: (route: PoolModel) => Promise<void>) => Promise<void>,
): Promise<void> {
  const { dir, benchDir, prompt, signal, finalTool } = request
  const playerDir = join(dir, 'player')
  signal.throwIfAborted()
  const resolved = await ctx.sessionController.resolveAgent(sessionId)
  if ('error' in resolved) throw new Error('bench player session unavailable')
  const { agent } = resolved
  agent.session.append('sandbox/mode', { mode: 'read-only' })
  setApprovalPolicy(agent.session, 'never')
  agent.ctx.tools.restrict({ allow: [] })
  signal.throwIfAborted()

  const names = new Set(['branch_bench_help', 'branch_bench', finalTool.name])
  const offGuard = agent.ctx.tools.guard(exec => names.has(exec.name) ? undefined : '这个工具在这里不可用。')
  // Node narrows the paths inside the OS sandbox, which also confines subprocess writes.
  const reads = request.readRoot ? [playerDir, request.readRoot, benchDir] : [dir, benchDir]
  const run = sandboxedChecks(ctx, [
    '--permission', ...reads.map(root => `--allow-fs-read=${root}`), `--allow-fs-write=${playerDir}`,
  ])
  const offHelp = agent.ctx.tools.register(defineTool({
    name: 'branch_bench_help', description: '读取审查台的 README.md。', parameters: {}, output: benchOutput,
    async execute() { return readFile(join(benchDir, 'README.md'), { encoding: 'utf8', signal }) },
  }))
  const offBench = agent.ctx.tools.register(defineTool({
    name: 'branch_bench', description: '在 player/ 目录里运行 node bench.mjs。', output: benchOutput,
    parameters: { args: { type: 'array', items: { type: 'string' }, required: true, description: '传给 bench.mjs 的参数，每个参数单独写。例如 ["start", "--world", "../world"]。' } },
    async execute({ args }, exec) {
      const command = request.benchArgs ? request.benchArgs(args) : args
      const result = await run([join(benchDir, 'bench.mjs'), ...command], playerDir, 60_000, AbortSignal.any([signal, exec.signal]), false)
      return [result.stdout, result.stderr, result.timedOut ? '命令超时。' : `退出码 ${result.code}`, result.truncated ? '输出已截断。' : ''].filter(Boolean).join('\n')
    },
  }))
  const offFinal = agent.ctx.tools.register(finalTool)
  const offStep = request.submitted && agent.ctx.on('agent/pre-step', (event, next) =>
    event.agent === agent && (signal.aborted || request.submitted!()) ? Promise.resolve({ kind: 'reject' }) : next(), { prepend: true })
  const transcript: string[] = [`会话 ${sessionId}`, '', '任务', prompt, '', '会话记录']
  const offTranscript = ctx.on('session/event', (session, event) => {
    if (String(session.header.id) !== String(sessionId)) return
    const line = lineOf(event, false)
    if (line) transcript.push(show(line))
  })
  try {
    await invoke(async route => {
      signal.throwIfAborted()
      agent.model.select({ provider: route.provider, model: route.model, reasoningEffort: ReasoningEffortId(route.effort ?? defaultEffort) })
      await playTurn(ctx, agent, prompt, signal)
    })
  } finally {
    offTranscript()
    offHelp()
    offBench()
    offFinal()
    offGuard()
    offStep?.()
    await writeFile(join(dir, 'transcript.txt'), `${transcript.join('\n')}\n`)
  }
}
