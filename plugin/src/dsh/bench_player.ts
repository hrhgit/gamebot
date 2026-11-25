/*
 * 提供三类试玩的受限玩家环境，管理一次性玩家的会话、开局与记录。
 */
import { benchGuard, benchInstructions } from './bench_program.ts'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent, AgentHandle } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { setApprovalPolicy } from '@deepseek-ai/dsh-user-approval'
import type { Workspace } from '@deepseek-ai/dsh-workspace'
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { lineOf, show } from '../team/activity.ts'
import type { PoolModel } from '../team/pool.ts'
import { benchWorker } from './check_runner.ts'
import { playerTools, exposePlayerTools, type BenchPlayerTools, type PlayerConclusion } from './player_tools.ts'
import { PLAYER_PRESET, requireSessionPreset } from './session_preset.ts'
import { bindSessionTools } from './session_tools.ts'
import { reasoning } from './reasoning.ts'
import { newSessionId, ownedSessions } from './owned_sessions.ts'
import { prepareOpening, sawPlayerScene, type PlayerOpening } from '../review/player_start.ts'

export { PLAYER_PRESET, requireSessionPreset }

export function playerBench(ctx: Context, options: {
  dir: string; workspaceRoot: string; world: string; benchDir: string; reads: string[]
  prepareWorkspace?: BenchPlayer['prepare']; tempRoot?: string
}) {
  const { dir, workspaceRoot, world, benchDir, reads, prepareWorkspace, tempRoot } = options
  const flags = ['--permission', ...reads.map(root => `--allow-fs-read=${root}`),
    `--allow-fs-read=${benchDir}`, `--allow-fs-write=${workspaceRoot}`]
  if (tempRoot) {
    const temp = Buffer.from(`for (const k of ['TMP','TEMP','TMPDIR']) process.env[k] = ${JSON.stringify(tempRoot)}`).toString('base64')
    flags.push('--import', `data:text/javascript;base64,${temp}`)
  }
  return benchWorker(ctx, flags, { cwd: dir, workspaceRoot, worldRoot: world, benchDir, outputLimit: 64 * 1024, prepareWorkspace })
}

export function equipPlayerTools(agent: Agent, binding: Omit<BenchPlayerTools, 'running'>, submitted?: () => boolean): () => void {
  const guard = benchGuard(new Set(playerTools.map(tool => tool.name)))
  const undo: Array<() => void> = []
  const close = () => { for (const dispose of undo.splice(0).reverse()) dispose() }
  try {
    undo.push(agent.ctx.tools.restrict({ allow: [] }))
    undo.push(agent.ctx.tools.guard(exec => binding.signal.aborted || submitted?.() ? '试玩已结束。' : guard(exec)))
    undo.push(exposePlayerTools(agent, playerTools))
    undo.push(bindSessionTools(agent, 'bench', { ...binding, running: false }))
  } catch (error) { close(); throw error }
  return close
}

export async function openPlayer(
  worker: ReturnType<typeof benchWorker>, world: string, opening: PlayerOpening, signal: AbortSignal,
): Promise<string | undefined> {
  return prepareOpening(world, opening, signal, (args, timeout, deadline) => worker.run(args, timeout, deadline))
}

const benchSessions = new WeakMap<Context, {
  sessions: ReturnType<typeof ownedSessions>
  shutdown: AbortController
}>()

function sessionsFor(ctx: Context) {
  const existing = benchSessions.get(ctx)
  if (existing) return existing
  const sessions = ownedSessions(ctx, 'gamebot bench', { orderedTeardown: true })
  const shutdown = new AbortController()
  const entry = { sessions, shutdown }
  ctx.effect(() => async () => {
    shutdown.abort()
    await sessions.drain(sessions.flushAndDispose)
    benchSessions.delete(ctx)
  }, 'gamebot: bench sessions')
  benchSessions.set(ctx, entry)
  return entry
}

// dsh-sandbox-policy owns this durable event and is mounted by dsh.
declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    'sandbox/mode': { mode: 'read-only' | 'workspace-write' | 'danger-full-access'; source?: 'delegation' }
  }
}

export async function hasPlayed(playerDir: string, signal: AbortSignal): Promise<boolean> {
  const played: unknown = await readFile(join(playerDir, 'session.json'), { encoding: 'utf8', signal })
    .then(text => JSON.parse(text)).catch(() => null)
  signal.throwIfAborted()
  // A saved scene proves the API was opened, including a scene with no legal action.
  return !!played && typeof played === 'object' && 'version' in played && played.version === 2 && sawPlayerScene(played)
}

function playTurn(ctx: Context, agent: Agent, prompt: string, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    let failure: unknown
    let finished = false
    const onAbort = () => {
      try {
        agent.cancel({ kind: 'user' })
        // Plugin teardown can remove the event listeners before the idle event.
        if (!finished) void agent.whenIdle().then(() => finish(), finish)
      } catch (error) { finish(error) }
    }
    function finish(error?: unknown) {
      if (finished) return
      finished = true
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

export interface BenchPlayer {
  executor?: import('@deepseek-ai/dsh-tools').ToolExecutor
  dir: string
  workspaceDir?: string
  sessionTitle?: string
  benchDir: string
  prompt: string
  signal: AbortSignal
  title: string
  prepare?(dir: string, signal: AbortSignal): Promise<void>
  readRoot?: string
  opening?: PlayerOpening
  openingFailed?(text: string): Promise<void>
  submitted?(): boolean
  release?(workspace: Workspace, session?: SessionId): Promise<void>
  finish(conclusion: PlayerConclusion, signal: AbortSignal): Promise<string>
}

/** Share the restricted bench session and transcript handling across both kinds of player. */
export async function runBenchPlayer(
  ctx: Context, request: BenchPlayer, defaultEffort: string,
  invoke: (turn: (route: PoolModel) => Promise<void>) => Promise<void>,
): Promise<void> {
  const { dir, signal } = request
  signal.throwIfAborted()
  const playerDir = join(dir, 'player')
  const workspaceRoot = request.readRoot ? dirname(dir) : playerDir
  const world = request.readRoot ?? join(dir, 'world')
  if (!request.readRoot) await request.prepare?.(dir, signal)
  // Node narrows the paths inside the OS sandbox, which also confines subprocess writes.
  const reads = request.readRoot ? [workspaceRoot, request.readRoot] : [dir]
  // Checked first, so a missing preset leaves no workspace behind.
  signal.throwIfAborted()
  const agentPreset = await requireSessionPreset(ctx, PLAYER_PRESET)
  signal.throwIfAborted()
  const workspace = await ctx.workspaceRegistry.create(request.workspaceDir ?? dir, request.title)
  let entered = false
  const sessionId = newSessionId()
  try {
    signal.throwIfAborted()
    const { sessions, shutdown } = sessionsFor(ctx)
    const playerSignal = AbortSignal.any([signal, shutdown.signal])
    // Keep creation, play and final cleanup visible to plugin teardown as one operation.
    await sessions.inOrder(sessionId, async () => {
      entered = true
      let handle: AgentHandle | undefined
      let worker: ReturnType<typeof benchWorker> | undefined
      try {
        worker = playerBench(ctx, { dir: playerDir, workspaceRoot, world, benchDir: request.benchDir, reads,
          prepareWorkspace: request.readRoot ? request.prepare : undefined })
        if (request.opening) {
          const failed = await openPlayer(worker, world, request.opening, playerSignal)
          if (failed) {
            if (!request.openingFailed) throw new Error(failed)
            await request.openingFailed(failed)
            return
          }
        }
        handle = await sessions.create(workspace, { sessionId, meta: { agentPreset } }, playerSignal, handle => handle,
          (_id, failed) => { handle = failed })
        playerSignal.throwIfAborted()
        await runBenchSession(ctx, { ...request, signal: playerSignal }, handle.agent, defaultEffort, worker, invoke)
      } finally {
        try { await worker?.close() }
        finally {
          try {
            if (request.release) await request.release(workspace, handle && sessionId)
            else if (handle) await sessions.archive(sessionId)
          }
          finally { if (handle) await sessions.flushAndDispose(sessionId, handle) }
        }
      }
    })
  } finally {
    if (!entered) await request.release?.(workspace)
  }
}

async function runBenchSession(
  ctx: Context, request: BenchPlayer, agent: Agent, defaultEffort: string,
  worker: ReturnType<typeof benchWorker>,
  invoke: (turn: (route: PoolModel) => Promise<void>) => Promise<void>,
): Promise<void> {
  const { dir, prompt, signal } = request
  const sessionId = agent.id
  signal.throwIfAborted()
  if (request.sessionTitle) {
    try { ctx.get('sessionTitle')?.rename(agent.session, request.sessionTitle) }
    catch (error) { ctx.logger.warn('gamebot: could not title review %s: %s', sessionId, String(error)) }
  }
  agent.session.append('sandbox/mode', { mode: 'read-only' })
  setApprovalPolicy(agent.session, 'never')
  signal.throwIfAborted()

  const offExecutor = request.executor && agent.ctx.tools.setExecutor(request.executor)
  const offInstructions = request.executor && agent.ctx.systemPrompt.section(benchInstructions)
  const unbind = equipPlayerTools(agent, { benchDir: request.benchDir, signal, worker, finish: request.finish }, request.submitted)
  const offDisposed = ctx.on('agent/disposed', event => { if (event.agent === agent) unbind() })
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
      agent.model.select({ provider: route.provider, model: route.model, ...reasoning(route.effort ?? defaultEffort) })
      await playTurn(ctx, agent, prompt, signal)
    })
  } finally {
    unbind()
    offDisposed()
    offTranscript()
    offInstructions?.()
    offExecutor?.()
    offStep?.()
    await writeFile(join(dir, 'transcript.txt'), `${transcript.join('\n')}\n`)
  }
}
