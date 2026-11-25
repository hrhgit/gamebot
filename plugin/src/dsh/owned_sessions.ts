/*
 * 负责插件持有的 dsh 会话的创建、恢复、按会话串行操作和卸载。
 */
import type { Context } from '@deepseek-ai/cordis'
import { installModelSelection, type Agent, type AgentHandle, type CreateAgentOptions } from '@deepseek-ai/dsh-agent'
import { SessionId } from '@deepseek-ai/dsh-session'
import type { Workspace } from '@deepseek-ai/dsh-workspace'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'

const errorMessage = (error: unknown) =>
  typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : String(error)

export function newSessionId(): SessionId {
  return SessionId(`session-${randomUUID()}`)
}

/** sessionQuery is available by capability lookup even without a plugin inject declaration. */
export function sessionQueryOf(ctx: Context) {
  const query = ctx.get('sessionQuery')
  if (!query) throw new Error('dsh sessionQuery 服务不可用')
  return query
}

export async function observeSession<T>(
  ctx: Context, id: SessionId,
  read: (observation: Awaited<ReturnType<ReturnType<typeof sessionQueryOf>['observeSession']>>) => T,
): Promise<T> {
  const observation = await sessionQueryOf(ctx).observeSession(id)
  try { return read(observation) }
  finally { observation[Symbol.dispose]() }
}

export function observedPreset(observation: { projections?: { values: { agentPreset?: string | null } } }): string | undefined {
  if (!observation.projections) throw new Error('dsh: session observation requires projections')
  return observation.projections.values.agentPreset ?? undefined
}

export function ownedSessions(ctx: Context, label: string, options: { sessionName?: string; orderedTeardown?: boolean } = {}) {
  // Cordis starts sibling teardown effects concurrently. Keep dsh's automatic
  // disposal on the root fiber so plugin cleanup can archive/flush first and
  // can retain members whose inbox would be cleared by dsh's disposer.
  const owner = options.orderedTeardown ? ctx.extend({ fiber: ctx.root.fiber }) : ctx
  const owned = new Map<string, AgentHandle>()
  const disposing = new Map<string, Promise<void>>()
  const operations = new Map<string, Promise<void>>()
  const creating = new Set<Promise<unknown>>()

  ctx.on('agent/disposed', ({ agent }) => {
    const id = String(agent.id)
    if (owned.get(id)?.agent === agent) owned.delete(id)
  })

  function inOrder<T>(id: string, operation: () => Promise<T>): Promise<T> {
    const result = (operations.get(id) ?? Promise.resolve()).then(operation)
    const settled = result.then(() => undefined, () => undefined).then(() => disposing.get(id))
    operations.set(id, settled)
    void settled.then(() => { if (operations.get(id) === settled) operations.delete(id) })
    return result
  }

  async function composition(preset?: string) {
    const presets = ctx.get('agentPresets')
    if (!presets && preset !== undefined) throw new Error('dsh 预设服务不可用')
    const selected = preset ?? (await presets?.resolve(undefined))?.id
    const defaults = ctx.get('agentDefaultModel')
    return {
      agentPreset: selected,
      ...(defaults && { agentOptions: {
        get provider() { return defaults.currentSelection().provider },
        get model() { return defaults.currentSelection().model },
        get reasoningEffort() { return defaults.currentSelection().reasoningEffort },
      } }),
      setup: async (agentCtx: Context) => {
        installModelSelection(agentCtx)
        await presets?.mount(agentCtx, selected)
      },
    }
  }

  function dispose(id: string, handle: AgentHandle, ready?: () => boolean): Promise<void> | undefined {
    if (owned.get(id) !== handle) return
    const pending = disposing.get(id)
    if (pending) return pending
    const disposal = Promise.resolve().then(async () => {
      // Recheck after the flush and immediately before dsh can clear the inbox.
      if (ready && !ready()) return
      try { await handle.dispose() }
      finally { if (owned.get(id) === handle) owned.delete(id) }
    }).catch(error => ctx.logger.warn(`${label}: could not dispose session %s: %s`, id, errorMessage(error)))
      .finally(() => { disposing.delete(id) })
    disposing.set(id, disposal)
    return disposal
  }

  async function flushAndDispose(id: string, handle: AgentHandle, ready?: () => boolean): Promise<void> {
    if (owned.get(id) !== handle) return
    try {
      if (!await ctx.sessions.flush(handle.agent.session)) throw new Error('会话未确认落盘')
    } catch (error) {
      ctx.logger.warn(`${label}: could not flush session %s: %s`, id, errorMessage(error))
      return
    }
    await dispose(id, handle, ready)
  }

  async function archive(id: string): Promise<void> {
    try {
      await ctx.workspaceRegistry.archiveSession(SessionId(id), { stopActivity: true })
    } catch (error) {
      ctx.logger.warn(`${label}: could not archive unused session %s: %s`, id, errorMessage(error))
    }
  }

  function create<T>(
    workspace: Workspace,
    options: Pick<CreateAgentOptions, 'sessionId' | 'meta' | 'seed' | 'inheritedEventCount'>,
    signal: AbortSignal | undefined,
    initialize: (handle: AgentHandle) => T | Promise<T>,
    onFailure: (id: string, handle: AgentHandle) => void | Promise<void> = async (id, handle) => {
      await archive(id)
      await flushAndDispose(id, handle)
    },
  ): Promise<T> {
    const task = (async () => {
      const { sessionId: id, meta } = options
      await mkdir(workspace.path, { recursive: true })
      const { agentPreset, ...setup } = await composition(meta?.agentPreset)
      signal?.throwIfAborted()
      // Wait even if cancelled. A handle that arrives late still needs cleanup.
      const handle = await owner.agents.create({
        ...options, meta: { cwd: workspace.path, ...meta, agentPreset }, ...setup,
      })
      owned.set(id, handle)
      try {
        await workspace.attachSession(id)
        return await initialize(handle)
      } catch (error) {
        await onFailure(id, handle)
        throw error
      }
    })()
    creating.add(task)
    void task.then(() => creating.delete(task), () => creating.delete(task))
    return task
  }

  async function resume(id: SessionId, preset: () => Promise<string | undefined>, signal?: AbortSignal) {
    try {
      const choice = await preset()
      const { agentPreset: _preset, ...setup } = await composition(choice)
      signal?.throwIfAborted()
      const handle = await owner.agents.resume({ resumeSessionId: id, ...setup })
      owned.set(id, handle)
      return { agent: handle.agent, handle }
    } catch (error) {
      let agent = ctx.agents.get(id)
      if (!agent && typeof error === 'object' && error !== null && 'name' in error && error.name === 'SessionAlreadyOwnedError') {
        const timeout = AbortSignal.timeout(10_000)
        const polling = signal ? AbortSignal.any([signal, timeout]) : timeout
        try {
          while (!agent) {
            await wait(50, undefined, { signal: polling })
            agent = ctx.agents.get(id)
          }
        } catch (waitError) {
          signal?.throwIfAborted()
          if (!timeout.aborted) throw waitError
        }
      }
      signal?.throwIfAborted()
      if (!agent) throw new Error(`无法恢复${options.sessionName ?? '会话'} ${id}：${errorMessage(error)}`, { cause: error })
      return { agent, handle: undefined }
    }
  }

  async function drain(release = dispose): Promise<void> {
    await Promise.allSettled([...creating, ...operations.values()])
    await Promise.allSettled([...disposing.values(), ...[...owned].map(([id, handle]) => release(id, handle))])
  }

  return { get: (id: string) => owned.get(id), inOrder, create, resume, archive, dispose, flushAndDispose, drain }
}
