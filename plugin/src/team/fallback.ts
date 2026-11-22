import { modelKey, modelLabel } from './pool.ts'
import type { ModelPool, PoolModel } from './pool.ts'

/** What a provider answers when a model's allowance is used up, as opposed to a call that merely failed. */
export const EXHAUSTED = /quota|usage limit|rate[_ -]limit|too many requests|weekly|insufficient|billing|\b429\b|额度/i
export const BLOCKED = new RegExp([
  String.raw`\b(?:permission|authentication)_error\b`,
  String.raw`\baccount\s+(?:(?:has been|is|was)\s+)?(?:(?:temporarily|permanently)\s+)?(?:suspended|disabled|banned|deactivated)\b`,
  String.raw`\binvalid[ _-]api[ _-]key\b`,
  String.raw`\bHTTP(?:/\d+(?:\.\d+)?)?\s+(?:401|403|405)\b`,
  String.raw`^\s*(?:PI_AI_ERROR:\s*)?(?:401|403|405)(?=\s*(?:$|[:{])|\s+(?:Unauthorized|Forbidden|Method Not Allowed)\b)`,
].join('|'), 'i')

/** Runs a history-free call on its preferred route or on the first usable stand-in. */
export function createFallback(pool: ModelPool, refresh: () => Promise<void>, note: (text: string) => void) {
  return {
    async call<T>(primary: PoolModel, run: (route: PoolModel) => Promise<T>, signal?: AbortSignal): Promise<T> {
      await refresh()
      const tried = new Set([modelKey(primary)])
      let route: PoolModel | undefined = pool.isBlocked(primary) || pool.isResting(primary) ? undefined : primary
      let failure: unknown = new Error('No model is available for the helper call')
      while (true) {
        signal?.throwIfAborted()
        if (!route) {
          route = pool.available().find(candidate => !tried.has(modelKey(candidate)))
          if (!route) throw failure
          tried.add(modelKey(route))
          note(`Helper call for ${modelLabel(primary)} is using ${modelLabel(route)}`)
        }
        try { return await run(route) } catch (error) {
          signal?.throwIfAborted()
          const reason = error instanceof Error ? error.message : String(error)
          if (BLOCKED.test(reason)) pool.block(route, reason)
          else if (EXHAUSTED.test(reason)) pool.rest(route)
          else throw error
          failure = error
          route = undefined
          await refresh()
        }
      }
    },
  }
}
