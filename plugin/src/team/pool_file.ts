import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { assignModels, isRoute, modelKey, modelLabel, parsePool } from './pool.ts'
import type { ModelPool, ModelRoute, PoolModel } from './pool.ts'

const missing = (error: unknown): boolean => (error as NodeJS.ErrnoException | null)?.code === 'ENOENT'
const reason = (error: unknown): string => error instanceof Error ? error.message : String(error)

function stampOf(path: string): string {
  const file = statSync(path, { bigint: true })
  return `${file.mtimeNs}:${file.ctimeNs}:${file.ino}:${file.size}`
}

function parseJson(content: string): unknown {
  try { return JSON.parse(content.replace(/^\uFEFF/, '')) } catch { throw new Error('Invalid JSON') }
}

function writeJson(path: string, value: unknown): string {
  const temporary = `${path}.${randomUUID()}.tmp`
  const content = `${JSON.stringify(value, null, 2)}\n`
  try {
    writeFileSync(temporary, content, { flag: 'wx' })
    renameSync(temporary, path)
  } finally {
    try { unlinkSync(temporary) } catch { /* renamed or never created */ }
  }
  return content
}

interface PoolFileOptions {
  dir: string
  exists(route: ModelRoute): Promise<boolean>
  note(text: string): void
}

export class PoolFile {
  private readonly path: string
  private readonly assignmentsPath: string
  private readonly options: PoolFileOptions
  private readonly pool: ModelPool
  private stamp: string | undefined
  private appliedContent: string | undefined
  private pending = Promise.resolve()
  private planned = new Map<string, ModelRoute>()
  private readonly current = new Map<string, ModelRoute>()
  private assignmentsDirty = false

  constructor(pool: ModelPool, options: PoolFileOptions) {
    this.pool = pool
    this.options = options
    this.path = join(options.dir, 'models.json')
    this.assignmentsPath = join(options.dir, 'model_assignments.json')
  }

  async init(seed: readonly PoolModel[]): Promise<void> {
    mkdirSync(this.options.dir, { recursive: true })
    try { statSync(this.path) } catch (error) {
      if (missing(error)) {
        try { writeFileSync(this.path, `${JSON.stringify({ models: seed }, null, 2)}\n`, { flag: 'wx' }) }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') this.options.note(`Could not seed models.json: ${reason(error)}`) }
      }
    }
    await this.refresh()
    try {
      const saved = parseJson(readFileSync(this.assignmentsPath, 'utf8'))
      if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) throw new Error('Expected member assignments')
      for (const [id, route] of Object.entries(saved)) {
        if (/^a\d+$/.test(id) && isRoute(route)) this.current.set(id, { provider: route.provider, model: route.model })
      }
    } catch (error) { if (!missing(error)) this.options.note(`Could not load model_assignments.json: ${reason(error)}`) }
    this.planned = new Map(this.current)
  }

  private async resolve(models: PoolModel[]): Promise<ModelPool['entries']> {
    const entries = await Promise.all(models.map(async route => {
      try { return { route, found: await this.options.exists(route) } }
      catch { return { route, found: false } }
    }))
    for (const { route, found } of entries) {
      if (!found) this.options.note(`Model not found: ${modelLabel(route)}`)
    }
    return entries
  }

  private usable(entries: ModelPool['entries']): boolean {
    return entries.some(entry => entry.found && entry.route.enabled !== false)
  }

  private serialize(action: () => Promise<void>): Promise<void> {
    const next = this.pending.then(action)
    this.pending = next.catch(() => {})
    return next
  }

  refresh(): Promise<void> {
    return this.serialize(async () => {
      let stamp: string
      try {
        stamp = stampOf(this.path)
      } catch (error) {
        stamp = reason(error)
        if (this.stamp !== stamp) this.options.note(`Could not read models.json: ${stamp}`)
        this.stamp = stamp
        return
      }
      if (this.stamp === stamp) return
      this.stamp = stamp
      try {
        const content = readFileSync(this.path, 'utf8')
        const entries = await this.resolve(parsePool(parseJson(content)))
        const usable = this.usable(entries)
        if (usable || !this.usable(this.pool.entries)) {
          this.pool.entries = entries
          if (this.appliedContent !== content) this.pool.clearBlocks()
          this.appliedContent = content
        }
        if (!usable) throw new Error('The pool needs at least one enabled, registered model')
      } catch (error) {
        this.options.note(`Ignoring models.json: ${reason(error)}`)
      }
    })
  }

  replace(input: unknown): Promise<void> {
    return this.serialize(async () => {
      const entries = await this.resolve(parsePool(input))
      if (!this.usable(entries)) throw new Error('The pool needs at least one enabled, registered model')
      this.appliedContent = writeJson(this.path, { models: entries.map(entry => entry.route) })
      this.pool.entries = entries
      this.pool.clearBlocks()
      try { this.stamp = stampOf(this.path) } catch { this.stamp = undefined }
    })
  }

  plan(ids: readonly string[], available: readonly PoolModel[]): ReadonlyMap<string, ModelRoute> {
    // A partly applied move still reserves its destination when another member reaches a step boundary.
    this.planned = assignModels(ids, available.length ? this.planned : this.current, available)
    return this.planned
  }

  assigned(id: string): ModelRoute | undefined { return this.current.get(id) }

  remember(id: string, route: ModelRoute): void {
    const old = this.current.get(id)
    if (!old || modelKey(old) !== modelKey(route)) {
      this.current.set(id, { provider: route.provider, model: route.model })
      this.assignmentsDirty = true
    }
    if (!this.assignmentsDirty) return
    try {
      writeJson(this.assignmentsPath, Object.fromEntries(this.current))
      this.assignmentsDirty = false
    } catch (error) { this.options.note(`Could not save model_assignments.json: ${reason(error)}`) }
  }
}
