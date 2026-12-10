/*
 * Validate model routes, track availability, and keep each member on a stable channel.
 */
import { classifyModelFailure, type ModelFailureKind } from './model_failure.ts'

export interface ModelRoute { provider: string; model: string }
export interface PoolModel extends ModelRoute { effort?: string; enabled?: boolean }
export interface ModelView extends PoolModel {
  status: 'available' | 'disabled' | 'missing' | 'resting' | 'blocked' | 'recovering'
  restUntil: string | null
}

export const modelKey = ({ provider, model }: ModelRoute): string => JSON.stringify([provider, model])
export const modelLabel = ({ provider, model }: ModelRoute): string => `${provider}/${model}`

function channelKey({ provider, model }: ModelRoute): string {
  if (provider === 'magpie' || provider.startsWith('magpie-')) {
    const slash = model.indexOf('/')
    if (slash > 0) return JSON.stringify(['magpie', model.slice(0, slash)])
  }
  return JSON.stringify([provider])
}

const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''
export const isRoute = (value: unknown): value is ModelRoute => object(value) && nonempty(value.provider) && nonempty(value.model)
const fields = new Set(['provider', 'model', 'effort', 'enabled'])

export function parsePool(value: unknown): PoolModel[] {
  if (!object(value) || !Array.isArray(value.models)) throw new Error('models must be an array')
  const seen = new Set<string>()
  return value.models.map((entry: unknown, index: number): PoolModel => {
    const at = `models[${index}]`
    if (!object(entry) || !isRoute(entry)) throw new Error(`${at} needs a provider and model`)
    if (Object.keys(entry).some(key => !fields.has(key))) throw new Error(`${at} contains an unknown field`)
    const { provider, model, effort, enabled } = entry
    if (effort !== undefined && typeof effort !== 'string') throw new Error(`${at}.effort must be a string`)
    if (enabled !== undefined && typeof enabled !== 'boolean') throw new Error(`${at}.enabled must be a boolean`)
    const row = { provider: provider.trim(), model: model.trim(), ...(effort === undefined ? {} : { effort: effort.trim() }), ...(enabled === undefined ? {} : { enabled }) }
    const key = modelKey(row)
    if (seen.has(key)) throw new Error(`Duplicate model: ${modelLabel(row)}`)
    seen.add(key)
    return row
  })
}

/** Keep usable assignments and distribute the remaining members by channel, breaking ties in pool order. */
export function assignModels(ids: readonly string[], previous: ReadonlyMap<string, ModelRoute>, available: readonly PoolModel[]): Map<string, ModelRoute> {
  const byRoute = new Map(available.map(route => [modelKey(route), route]))
  const loads = new Map<string, number>()
  const assignments = new Map<string, ModelRoute>()
  const unassigned: string[] = []
  const load = (route: ModelRoute) => loads.get(channelKey(route)) ?? 0
  const assign = (id: string, route: ModelRoute) => {
    assignments.set(id, route)
    const channel = channelKey(route)
    loads.set(channel, (loads.get(channel) ?? 0) + 1)
  }

  for (const id of new Set(ids)) {
    const prior = previous.get(id)
    const route = prior && (available.length ? byRoute.get(modelKey(prior)) : prior)
    if (route) assign(id, route)
    else unassigned.push(id)
  }
  if (!available.length) return assignments

  for (const id of unassigned) {
    const prior = previous.get(id)
    const channel = prior && channelKey(prior)
    const sameChannel = channel ? available.filter(route => channelKey(route) === channel) : []
    const sameModel = available.filter(route => route.model === prior?.model)
    const candidates = sameChannel.length ? sameChannel : sameModel.length ? sameModel : available
    assign(id, candidates.reduce((best, route) => load(route) < load(best) ? route : best))
  }
  return assignments
}

const FIRST_PROBE_MS = 60_000
const MAX_PROBE_DELAY_MS = 15 * 60_000
interface Recovery { route: PoolModel; retryAt: number; delay: number }

/** Rest, refusal and recovery state are shared by members and helper calls in this pool. */
export class ModelPool {
  entries: Array<{ route: PoolModel; found: boolean }> = []
  private readonly resting = new Map<string, number>()
  private readonly blocked = new Set<string>()
  private readonly recovering = new Map<string, Recovery>()
  private probing = false
  private noneAvailable = false
  private readonly restMs: number
  private readonly note: (text: string) => void
  private readonly now: () => number

  constructor(restMs: number, note: (text: string) => void, now: () => number = Date.now) {
    this.restMs = restMs
    this.note = note
    this.now = now
  }

  isResting(route: ModelRoute): boolean { return this.restUntil(route) !== null }
  isBlocked(route: ModelRoute): boolean {
    const key = modelKey(route)
    return this.blocked.has(key) || this.recovering.has(key)
  }
  clearBlocks(): void {
    this.blocked.clear()
    this.recovering.clear()
  }

  private restUntil(route: ModelRoute): string | null {
    const until = this.resting.get(modelKey(route))
    return until !== undefined && until > this.now() ? new Date(until).toISOString() : null
  }

  rest(route: ModelRoute): void {
    if (this.isBlocked(route) || this.isResting(route)) return
    this.resting.set(modelKey(route), this.now() + this.restMs)
    this.note(`${modelLabel(route)} exhausted its allowance and will rest`)
    this.available()
  }

  block(route: ModelRoute, reason: string): void {
    const key = modelKey(route)
    if (this.blocked.has(key)) return
    this.recovering.delete(key)
    this.blocked.add(key)
    this.note(`${modelLabel(route)} was refused by its provider and is blocked: ${reason.slice(0, 200)}`)
    this.available()
  }

  recordFailure(route: PoolModel, kind: ModelFailureKind, reason: string): void {
    if (kind === 'blocked') { this.block(route, reason); return }
    if (kind === 'quota') { this.rest(route); return }
    if (this.isBlocked(route)) return
    const key = modelKey(route)
    const configured = this.entries.find(entry => modelKey(entry.route) === key)?.route ?? route
    if (configured.enabled === false) return
    this.recovering.set(key, { route: configured, retryAt: this.now() + FIRST_PROBE_MS, delay: FIRST_PROBE_MS })
    this.note(`${modelLabel(route)} is isolated after a gateway DNS failure; probing in 1 minute`)
    this.available()
  }

  async recover(probe: (route: PoolModel) => Promise<void>, signal: AbortSignal): Promise<void> {
    if (signal.aborted || this.probing) return
    const now = this.now()
    const next = [...this.recovering.entries()].filter(([, entry]) => entry.retryAt <= now)
      .sort(([, a], [, b]) => a.retryAt - b.retryAt)[0]
    if (!next) return
    const [key, entry] = next
    const { route } = entry
    this.probing = true
    try {
      await probe(route)
      if (signal.aborted || this.recovering.get(key) !== entry) return
      this.recovering.delete(key)
      this.resting.delete(key)
      this.note(`${modelLabel(route)} passed its recovery probe and is available again`)
      this.available()
    } catch (error) {
      if (signal.aborted || this.recovering.get(key) !== entry) return
      const failure = classifyModelFailure(error)
      if (failure === 'blocked') {
        this.block(route, error instanceof Error ? error.message : String(error))
        return
      }
      entry.delay = Math.min(entry.delay * 2, MAX_PROBE_DELAY_MS)
      entry.retryAt = this.now() + (failure === 'quota' ? Math.max(entry.delay, this.restMs) : entry.delay)
      this.note(`${modelLabel(route)} did not pass its recovery probe; next probe at ${new Date(entry.retryAt).toISOString()}`)
    } finally {
      this.probing = false
    }
  }

  available(): PoolModel[] {
    const enabled = this.entries.filter(entry => entry.found && entry.route.enabled !== false)
    const available = enabled.map(entry => entry.route).filter(route => !this.isBlocked(route) && !this.isResting(route))
    const noneAvailable = enabled.length > 0 && available.length === 0
    if (noneAvailable && !this.noneAvailable) this.note('No team model is available; keeping existing assignments')
    this.noneAvailable = noneAvailable
    return available
  }

  view(): ModelView[] {
    return this.entries.map(({ route, found }) => {
      const key = modelKey(route)
      const blocked = this.blocked.has(key)
      const recovery = this.recovering.get(key)
      const restUntil = blocked ? null : recovery ? new Date(recovery.retryAt).toISOString() : this.restUntil(route)
      return { ...route, status: route.enabled === false ? 'disabled' : !found ? 'missing' : blocked ? 'blocked' : recovery ? 'recovering' : restUntil ? 'resting' : 'available', restUntil }
    })
  }
}
