import type { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { ModelPool, PoolModel } from '../team/pool.ts'
import { reasoning } from './reasoning.ts'

/** Probe a quarantined route through dsh without any member history or tools. */
export function watchModelRecovery(ctx: Context, pool: ModelPool, effort: string): void {
  ctx.effect(() => {
    const controller = new AbortController()
    const probe = async (route: PoolModel) => {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)])
      const message = createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'Reply with exactly OK.' }] })
      let answer = ''
      let finished = false
      for await (const chunk of ctx.llm.stream({
        provider: route.provider, model: route.model, ...reasoning(route.effort ?? effort),
        messages: [message], maxTokens: 128, signal,
      })) {
        if (chunk.type === 'finish') {
          const reason = chunk.reason
          if (reason.kind === 'error') throw reason.failure
          finished = reason.kind === 'stop'
        }
        if (chunk.type === 'text-delta') answer += chunk.text
      }
      signal.throwIfAborted()
      if (!finished || answer.trim().length === 0) throw new Error('Model recovery probe did not complete a text response')
    }
    let pending: Promise<void> | undefined
    const timer = setInterval(() => {
      if (pending) return
      pending = pool.recover(probe, controller.signal).catch(() => {
        ctx.logger.warn('gamebot: model recovery check could not be completed')
      }).finally(() => { pending = undefined })
    }, 15_000)
    timer.unref()
    return async () => {
      clearInterval(timer)
      controller.abort()
      await pending
    }
  }, 'gamebot: model recovery')
}
