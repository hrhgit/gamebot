import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { seedGrammar } from './grammar.ts'
import type { BatchMetrics, CaseRecord, Episode, GapGroup, Grammar, RuleCase, RuleSet, WaitingQuestion } from './types.ts'

export interface SchedulerState {
  /** Number of the last batch that finished. */
  lastBatch: number
  /** Source indexes of pool episodes already shown to agents. */
  used: number[]
  switches: { growGrammar: boolean; growRules: boolean }
  /** Gap groups not yet resolved, carried over to later batches. */
  pending: GapGroup[]
  /** Accuracy of the arbitration seats on planted known-answer questions. */
  seats: Record<string, { planted: number; correct: number }>
  /** What rule work found missing in the base, with the question it was found on; goes into the next batch's sorting of gaps. */
  ruleNeeds?: { detail: string; caseId: string }[]
  /** Rule questions the base could not write in full; their gaps are put to the base again in every batch until they can be asked. */
  waiting?: WaitingQuestion[]
}

/**
 * The repository as files: the growable base, the case base, work items per batch and the
 * record of every model call. Agents never read it; the scheduler hands each of them an excerpt.
 */
export class Repository {
  readonly dir: string

  constructor(dir: string) {
    this.dir = dir
    mkdirSync(dir, { recursive: true })
    if (!existsSync(this.path('grammar', 'version.json'))) this.saveGrammar(seedGrammar(), 'seed')
  }

  path(...parts: string[]): string { return join(this.dir, ...parts) }

  readJson<T>(file: string, fallback: T): T {
    if (!existsSync(file)) return fallback
    return JSON.parse(readFileSync(file, 'utf8')) as T
  }

  writeJson(file: string, value: unknown): void {
    mkdirSync(dirname(file), { recursive: true })
    const temporary = `${file}.tmp`
    writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
    renameSync(temporary, file)
  }

  writeText(file: string, text: string): void {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text, 'utf8')
  }

  appendLine(file: string, value: unknown): void {
    mkdirSync(dirname(file), { recursive: true })
    appendFileSync(file, `${JSON.stringify(value)}\n`, 'utf8')
  }

  readLines<T>(file: string): T[] {
    if (!existsSync(file)) return []
    return readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as T)
  }

  // ----- the base -----

  loadGrammar(): Grammar {
    const version = this.readJson<{ version: number }>(this.path('grammar', 'version.json'), { version: 1 })
    return {
      version: version.version,
      state: this.readJson(this.path('grammar', 'state.json'), seedGrammar().state),
      roles: this.readJson(this.path('grammar', 'roles.json'), []),
      verbs: this.readJson(this.path('grammar', 'verbs.json'), []),
      effects: this.readJson(this.path('grammar', 'effects.json'), {}),
    }
  }

  /** Writes the base and keeps a full copy of every version, so any ruling can be replayed. */
  saveGrammar(grammar: Grammar, note: string): void {
    this.writeJson(this.path('grammar', 'state.json'), grammar.state)
    this.writeJson(this.path('grammar', 'roles.json'), grammar.roles)
    this.writeJson(this.path('grammar', 'verbs.json'), grammar.verbs)
    this.writeJson(this.path('grammar', 'effects.json'), grammar.effects)
    this.writeJson(this.path('grammar', 'version.json'), { version: grammar.version, note, at: new Date().toISOString() })
    this.writeJson(this.path('grammar', 'history', `v${String(grammar.version).padStart(4, '0')}.json`), { ...grammar, note })
  }

  // ----- scheduler state -----

  loadState(): SchedulerState {
    return this.readJson<SchedulerState>(this.path('state.json'), {
      lastBatch: 0, used: [], switches: { growGrammar: true, growRules: true }, pending: [], seats: {},
    })
  }

  saveState(state: SchedulerState): void { this.writeJson(this.path('state.json'), state) }

  // ----- cases -----

  loadCases(): CaseRecord[] {
    const latest = new Map<string, CaseRecord>()
    for (const record of this.readLines<CaseRecord>(this.path('cases', 'cases.jsonl'))) latest.set(record.id, record)
    return [...latest.values()]
  }

  /** Cases are append-only; a later record with the same id replaces the earlier one. */
  saveCase(record: CaseRecord): void { this.appendLine(this.path('cases', 'cases.jsonl'), record) }

  // ----- rules and the questions they are measured on -----

  loadRules(): RuleSet {
    return this.readJson<RuleSet>(this.path('rules', 'rules.json'), { version: 0, rules: [] })
  }

  /** Writes the rule set and keeps a full copy of every version. */
  saveRules(rules: RuleSet, note: string): void {
    this.writeJson(this.path('rules', 'rules.json'), rules)
    this.writeJson(this.path('rules', 'history', `v${String(rules.version).padStart(4, '0')}.json`), { ...rules, note, at: new Date().toISOString() })
  }

  loadRuleCases(): RuleCase[] {
    const latest = new Map<string, RuleCase>()
    for (const record of this.readLines<RuleCase>(this.path('cases', 'rule_cases.jsonl'))) latest.set(record.id, record)
    return [...latest.values()]
  }

  /** Append-only, like the other cases: a later record with the same id replaces the earlier one. */
  saveRuleCase(record: RuleCase): void { this.appendLine(this.path('cases', 'rule_cases.jsonl'), record) }

  // ----- batches -----

  batchDir(batch: number): string { return this.path('batches', String(batch).padStart(4, '0')) }

  loadMetrics(): BatchMetrics[] {
    const root = this.path('batches')
    if (!existsSync(root)) return []
    return readdirSync(root).sort().map(name => this.readJson<BatchMetrics | null>(join(root, name, 'metrics.json'), null)).filter((item): item is BatchMetrics => item !== null)
  }
}

/** Reads the pool of source episodes, one JSON object per line. */
export function loadPool(file: string): Episode[] {
  if (!existsSync(file)) throw new Error(`the source pool ${file} does not exist; export it first (see tools/export_light_pool.py)`)
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line) as Episode)
}
