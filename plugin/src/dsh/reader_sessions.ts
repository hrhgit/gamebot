/*
 * 管理一次性审读会话及其卸载、恢复和取消。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { ownedSessions } from './owned_sessions.ts'

const readerSessions = new WeakMap<Context, {
  sessions: ReturnType<typeof ownedSessions>
  shutdown: AbortController
}>()

export function sessionsFor(ctx: Context) {
  const existing = readerSessions.get(ctx)
  if (existing) return existing
  const sessions = ownedSessions(ctx, 'gamebot reader', { orderedTeardown: true })
  const shutdown = new AbortController()
  const entry = { sessions, shutdown }
  ctx.effect(() => async () => {
    shutdown.abort()
    await sessions.drain(sessions.flushAndDispose)
    readerSessions.delete(ctx)
  }, 'gamebot: reader sessions')
  readerSessions.set(ctx, entry)
  return entry
}

// dsh-sandbox-policy owns this durable event and is mounted by dsh.
declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    'sandbox/mode': { mode: 'read-only' | 'workspace-write' | 'danger-full-access'; source?: 'delegation' }
  }
}

export function playTurn(ctx: Context, agent: Agent, prompt: string, signal: AbortSignal): Promise<void> {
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
      if (event.agent === agent) finish(new Error('reader session closed'))
    })
    signal.addEventListener('abort', onAbort, { once: true })
    try {
      agent.steer(createUserMessage({ content: [{ type: 'text', text: prompt }], source: { kind: 'user' } }))
    } catch (error) {
      finish(error)
    }
  })
}

