import { modelKey, modelLabel } from './pool.ts'
import type { ModelPool, PoolModel } from './pool.ts'
import { classifyModelFailure } from './model_failure.ts'

export { BLOCKED, EXHAUSTED } from './model_failure.ts'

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
          const kind = classifyModelFailure(error)
          if (!kind) throw error
          pool.recordFailure(route, kind, error instanceof Error ? error.message : String(error))
          failure = error
          route = undefined
          await refresh()
        }
      }
    },
  }
}
