export interface ModelRoute { provider: string; model: string }
export interface PoolModel extends ModelRoute { effort?: string; enabled?: boolean }
export interface ModelView extends PoolModel {
  status: 'available' | 'disabled' | 'missing' | 'resting' | 'blocked'
  restUntil: string | null
}

export const modelKey = ({ provider, model }: ModelRoute): string => JSON.stringify([provider, model])
export const modelLabel = ({ provider, model }: ModelRoute): string => `${provider}/${model}`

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

/**
 * The pool is a priority list: every member uses the first available model in pool order. A member leaves that model only
 * while it is unusable (resting, disabled, missing, blocked) and goes back to it as soon as it is available again, so a model back
 * from rest, or one added or moved to the front, takes everyone. While nothing is available, members keep their model.
 */
export function assignModels(ids: readonly string[], previous: ReadonlyMap<string, ModelRoute>, available: readonly PoolModel[]): Map<string, ModelRoute> {
  if (available.length > 0) return new Map(ids.map(id => [id, available[0]!] as const))
  return new Map(ids.flatMap(id => {
    const route = previous.get(id)
    return route ? [[id, route] as const] : []
  }))
}

/** Rest and block state is shared by members and helper calls, keyed by the exact route. */
export class ModelPool {
  entries: Array<{ route: PoolModel; found: boolean }> = []
  private readonly resting = new Map<string, number>()
  private readonly blocked = new Set<string>()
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
  isBlocked(route: ModelRoute): boolean { return this.blocked.has(modelKey(route)) }
  clearBlocks(): void { this.blocked.clear() }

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
    if (this.isBlocked(route)) return
    this.blocked.add(modelKey(route))
    this.note(`${modelLabel(route)} was refused by its provider and is blocked: ${reason.slice(0, 200)}`)
    this.available()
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
      const blocked = this.isBlocked(route)
      const restUntil = blocked ? null : this.restUntil(route)
      return { ...route, status: route.enabled === false ? 'disabled' : !found ? 'missing' : blocked ? 'blocked' : restUntil ? 'resting' : 'available', restUntil }
    })
  }
}
