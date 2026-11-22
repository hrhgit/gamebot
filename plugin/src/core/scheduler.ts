import { CHECKS_VERSION, checkAnnotation, checkLightAction, checkLightEmote, compareTurn, quoteInSource, turnContext, turnSource, type AnnotationCheck, type WrittenEffect } from './checks.ts'
import { canonical, computeEffect, effectWords, signature } from './effects.ts'
import { checkAction, checkPatch, countUsage, grammarSize, seedGrammar, type PatchItems } from './grammar.ts'
import { actionText, fencedBlock, parseAction, parseJsonReply } from './parse.ts'
import { SYSTEM, annotatorPrompt, arbiterPrompt, checkerPrompt, managerPrompt, proposerPrompt, proposerRepairPrompt, repairPrompt, triagePrompt, type UsageRow } from './prompts.ts'
import { Repository, loadPool, type SchedulerState } from './repo.ts'
import { RuleWork, type Desk } from './rule_work.ts'
import type { Answer, BatchMetrics, CaseRecord, Episode, GapGroup, GapItem, Grammar, ModelCaller, PatchLayer, Proposal, Question, RoleName, SeatAnswer, Turn } from './types.ts'

export interface SchedulerOptions {
  repoDir: string
  poolPath: string
  episodesPerBatch: number
  /** Batches to run per start; 0 runs until stopped or until the pool is used up. */
  maxBatches: number
  concurrency: number
  questionsPerCall: number
  /** Patches written per batch, base patches and rule patches together; the batch divides them by how much work each has. */
  proposalsPerBatch: number
  /** Steps of each recorded dialogue that are asked as rule questions. */
  stepsPerEpisode: number
  /** Scenes written for the game per batch; each ends on one rule question. */
  imaginedPerBatch: number
  /** Share of re-annotated gap turns that must use the patch's new entries. */
  adoptThreshold: number
  /** Share of the new lines the checker must find in the source. */
  upholdThreshold: number
  managerEvery: number
  plantedPerBatch: number
  retries: number
}

export const DEFAULT_OPTIONS: Omit<SchedulerOptions, 'repoDir' | 'poolPath'> = {
  episodesPerBatch: 2, maxBatches: 0, concurrency: 4, questionsPerCall: 5, proposalsPerBatch: 8,
  stepsPerEpisode: 2, imaginedPerBatch: 2,
  adoptThreshold: 0.5, upholdThreshold: 0.7, managerEvery: 3, plantedPerBatch: 2, retries: 2,
}

/** Divides a batch's patches between the base and the rules in proportion to the work each has; whoever has work gets at least one. */
export function splitSlots(total: number, base: number, rule: number): { base: number; rule: number } {
  if (base <= 0) return { base: 0, rule: Math.min(total, Math.max(0, rule)) }
  if (rule <= 0) return { base: Math.min(total, base), rule: 0 }
  if (total < 2) return { base: Math.min(total, base), rule: 0 }
  const forRule = Math.max(1, Math.min(total - 1, rule, Math.round((total * rule) / (base + rule))))
  const forBase = Math.min(base, total - forRule)
  return { base: forBase, rule: Math.min(rule, total - forBase) }
}

/**
 * The order in which gap groups go to the proposer: groups that hold up rule questions first (the
 * more questions, the earlier), then the groups reported from the most turns, then the oldest.
 */
export function proposalOrder(groups: GapGroup[]): GapGroup[] {
  const held = (group: GapGroup): number => new Set(group.items.flatMap(item => item.blocks ? [item.blocks] : [])).size
  const turns = (group: GapGroup): number => new Set(group.items.map(item => `${item.episode}:${item.turn}`)).size
  return groups.filter(group => group.items.length > 0).sort((x, y) => held(y) - held(x) || turns(y) - turns(x) || y.seen - x.seen)
}

export interface SchedulerStatus {
  running: boolean
  stopping: boolean
  phase: string
  batch: number
  lastBatch: number
  grammar: { version: number; size: ReturnType<typeof grammarSize>; verbs: string[] }
  switches: SchedulerState['switches']
  pending: { id: string; title: string; layer: PatchLayer; seen: number; rejected: number }[]
  seats: SchedulerState['seats']
  poolLeft: number | null
  metrics: BatchMetrics[]
  log: string[]
  lastError: string | null
  rules: {
    version: number
    /** Rules in force, and rules set aside because the base changed under them. */
    count: number
    stale: number
    /** Stored questions the rules are measured on, and how many of them are held back from the proposer. */
    questions: number
    frozen: number
    /** What rule work found missing in the base and has not yet been handed to the base's gap sorting. */
    needs: number
    /** Rule questions the base cannot write, or not in full; their gaps go to the proposer first. */
    waiting: number
    list: { id: string; note: string; when: string; if: number; then: string[]; batch: number; stale?: string }[]
  }
}

function patternText(pattern: unknown): string {
  if (typeof pattern === 'string') return pattern
  const { verb, subject, roles } = (pattern ?? {}) as { verb?: string; subject?: string; roles?: Record<string, unknown> }
  const inner = `${verb ?? '?'}(${Object.entries(roles ?? {}).map(([name, value]) => `${name}=${typeof value === 'string' ? value : `{${patternText(value)}}`}`).join(', ')})`
  return subject ? `${subject}: ${inner}` : inner
}

interface Annotated { reply: string; check: AnnotationCheck; repaired: boolean }
interface Judged { question: Question; answers: SeatAnswer[]; verdict: Answer; strength: CaseRecord['strength']; by: CaseRecord['by'] }

class Semaphore {
  private waiting: (() => void)[] = []
  private free: number
  constructor(limit: number) { this.free = Math.max(1, limit) }
  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.free > 0) this.free--
    else await new Promise<void>(resolve => this.waiting.push(resolve))
    try { return await task() } finally {
      const next = this.waiting.shift()
      if (next) next()
      else this.free++
    }
  }
}

function chunkQuestions(questions: Question[], size: number): Question[][] {
  const chunks: Question[][] = []
  for (const question of questions) {
    const key = `${question.episode}:${question.turn}`
    const home = chunks.find(chunk => chunk.length < size && !chunk.some(other => `${other.episode}:${other.turn}` === key))
    if (home) home.push(question)
    else chunks.push([question])
  }
  return chunks
}

function ratio(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 1000) / 1000 : null
}

/**
 * Runs the growth system. One batch grows the base (the list of tracked state, the grammar and
 * its effects) and the reaction rules together: the same annotations feed both, what the rule
 * work cannot write goes back to the base as a gap, and a base patch re-checks the rules.
 * The scheduler is a program, not an agent: it decides what each role agent receives, runs the
 * program checks, applies verified patches and records every call. Agents never see each
 * other's work except as it hands it on.
 */
export class Scheduler {
  readonly repo: Repository
  private readonly options: SchedulerOptions
  private readonly callModel: ModelCaller
  private readonly gate: Semaphore
  private running = false
  private stopping = false
  private phase = 'idle'
  private batch = 0
  private lastError: string | null = null
  private controller = new AbortController()
  private readonly log: string[] = []
  private callSeq = 0
  private calls: Record<string, number> = {}
  /** Which half of the work the calls being made belong to, and how many each has made in this batch. */
  private layer: 'base' | 'rule' = 'base'
  private layerCalls = { base: 0, rule: 0 }
  /** Notes that go with every annotation of an episode made up inside the batch. */
  private readonly notes = new Map<number, string>()
  private loop: Promise<void> | undefined

  constructor(options: SchedulerOptions, callModel: ModelCaller) {
    this.options = options
    this.callModel = callModel
    this.repo = new Repository(options.repoDir)
    this.gate = new Semaphore(options.concurrency)
  }

  // ---------- control ----------

  status(): SchedulerStatus {
    const grammar = this.repo.loadGrammar()
    const state = this.repo.loadState()
    let poolLeft: number | null = null
    try { poolLeft = loadPool(this.options.poolPath).filter(episode => !state.used.includes(episode.source_index)).length } catch { /* reported when a batch starts */ }
    const rules = this.repo.loadRules()
    const questions = this.repo.loadRuleCases().filter(question => !question.stale)
    return {
      running: this.running, stopping: this.stopping, phase: this.phase, batch: this.batch, lastBatch: state.lastBatch,
      grammar: { version: grammar.version, size: grammarSize(grammar), verbs: grammar.verbs.map(verb => `${verb.name}(${verb.roles.map(role => role.name).join(', ')})`) },
      switches: state.switches,
      pending: state.pending.map(group => ({ id: group.id, title: group.title, layer: group.layer, seen: group.seen, rejected: group.rejected })),
      seats: state.seats, poolLeft, metrics: this.repo.loadMetrics(), log: this.log.slice(-80), lastError: this.lastError,
      rules: {
        version: rules.version, count: rules.rules.filter(rule => !rule.stale).length, stale: rules.rules.filter(rule => rule.stale).length,
        questions: questions.length, frozen: questions.filter(question => question.frozen).length, needs: state.ruleNeeds?.length ?? 0, waiting: state.waiting?.length ?? 0,
        list: rules.rules.map(rule => ({ id: rule.id, note: rule.note, when: patternText(rule.when), if: rule.if.length, then: rule.then, batch: rule.created.batch, ...(rule.stale ? { stale: rule.stale } : {}) })),
      },
    }
  }

  setSwitches(switches: Partial<SchedulerState['switches']>): SchedulerState['switches'] {
    const state = this.repo.loadState()
    if (typeof switches.growGrammar === 'boolean') state.switches.growGrammar = switches.growGrammar
    if (typeof switches.growRules === 'boolean') state.switches.growRules = switches.growRules
    this.repo.saveState(state)
    return state.switches
  }

  /** Starts running batches. Returns false when a run is already going. */
  start(batches?: number): boolean {
    if (this.running) return false
    this.running = true
    this.stopping = false
    this.lastError = null
    this.controller = new AbortController()
    const limit = batches ?? this.options.maxBatches
    this.loop = (async () => {
      for (let done = 0; !this.stopping && (limit === 0 || done < limit); done++) {
        if (await this.runBatch() === 'exhausted') { this.note('the source pool has no unseen episodes left'); break }
      }
    })().catch(error => {
      this.lastError = error instanceof Error ? error.message : String(error)
      this.note(`stopped with an error: ${this.lastError}`)
    }).finally(() => { this.running = false; this.stopping = false; this.phase = 'idle' })
    return true
  }

  /** `now` aborts the calls in flight and discards the unfinished batch; otherwise the current batch is finished first. */
  stop(now = false): void {
    if (!this.running) return
    this.stopping = true
    this.note(now ? 'stopping now; the unfinished batch is discarded' : 'stopping after the current batch')
    if (now) this.controller.abort()
  }

  async idle(): Promise<void> { await this.loop }

  private note(message: string): void {
    const line = `${new Date().toTimeString().slice(0, 8)} ${message}`
    this.log.push(line)
    if (this.log.length > 400) this.log.splice(0, this.log.length - 400)
    this.repo.appendLine(this.repo.path('log', 'events.jsonl'), { at: new Date().toISOString(), batch: this.batch, message })
  }

  // ---------- model calls ----------

  private async ask(role: RoleName, copy: string, purpose: string, prompt: string): Promise<string> {
    const id = `${String(this.batch).padStart(4, '0')}-${String(++this.callSeq).padStart(4, '0')}-${role}-${copy}`
    this.calls[role] = (this.calls[role] ?? 0) + 1
    this.layerCalls[this.layer]++
    return await this.gate.run(async () => {
      const started = Date.now()
      let failure: unknown
      for (let attempt = 0; attempt <= this.options.retries; attempt++) {
        if (this.controller.signal.aborted) throw new Error('stopped')
        try {
          const reply = await this.callModel({ role, copy, purpose, system: SYSTEM[role], prompt }, this.controller.signal)
          if (!reply.trim()) throw new Error('the model returned an empty reply')
          const ms = Date.now() - started
          this.repo.writeJson(this.repo.path('log', 'io', `${id}.json`), { id, batch: this.batch, role, copy, purpose, attempt, ms, system: SYSTEM[role], prompt, reply })
          this.repo.appendLine(this.repo.path('log', 'calls.jsonl'), { id, at: new Date().toISOString(), batch: this.batch, role, copy, purpose, attempt, ms, ok: true, promptChars: prompt.length, replyChars: reply.length })
          return reply
        } catch (error) {
          failure = error
          if (this.controller.signal.aborted) break
          this.note(`${role}/${copy} call failed (${purpose}), attempt ${attempt + 1}: ${error instanceof Error ? error.message : String(error)}`)
          await new Promise(resolve => setTimeout(resolve, 1500 * (attempt + 1)))
        }
      }
      this.repo.appendLine(this.repo.path('log', 'calls.jsonl'), { id, at: new Date().toISOString(), batch: this.batch, role, copy, purpose, ms: Date.now() - started, ok: false, error: failure instanceof Error ? failure.message : String(failure) })
      throw failure instanceof Error ? failure : new Error(String(failure))
    })
  }

  /** Asks for JSON; a reply that cannot be read is asked for once more. */
  private async askJson<T>(role: RoleName, copy: string, purpose: string, prompt: string): Promise<{ value: T; reply: string }> {
    const reply = await this.ask(role, copy, purpose, prompt)
    try { return { value: parseJsonReply<T>(reply), reply } } catch {
      const again = await this.ask(role, copy, `${purpose} (unreadable reply, asked again)`, prompt)
      return { value: parseJsonReply<T>(again), reply: again }
    }
  }

  // ---------- annotation ----------

  /** What the rule work may use of the scheduler: calls, annotation, the repository and the log. */
  private desk(): Desk {
    return {
      repo: this.repo, batch: this.batch,
      options: { stepsPerEpisode: this.options.stepsPerEpisode, imaginedPerBatch: this.options.imaginedPerBatch, questionsPerCall: this.options.questionsPerCall },
      ask: (role, copy, purpose, prompt) => this.ask(role, copy, purpose, prompt),
      askJson: <T>(role: RoleName, copy: string, purpose: string, prompt: string) => this.askJson<T>(role, copy, purpose, prompt),
      annotate: (episode, grammar, copy, only, note) => this.annotate(episode, grammar, copy, only, note),
      check: async (questions, purpose) => (await this.check(questions, purpose)).map(item => ({ question: item.question, verdict: item.verdict })),
      setNote: (episode, note) => { this.notes.set(episode, note) },
      note: message => this.note(message),
      aborted: () => this.controller.signal.aborted,
    }
  }

  private async annotate(episode: Episode, grammar: Grammar, copy: string, only?: string[], note?: string): Promise<Annotated> {
    const prompt = annotatorPrompt(episode, grammar, only, note ?? this.notes.get(episode.episode))
    const first = await this.ask('annotator', copy, `annotate episode ${episode.episode}${only ? ` turns ${only.join(',')}` : ''} with grammar v${grammar.version}`, prompt)
    const firstCheck = checkAnnotation(first, episode, grammar, only)
    if (firstCheck.problems.length === 0) return { reply: first, check: firstCheck, repaired: false }
    const second = await this.ask('annotator', copy, `repair annotation of episode ${episode.episode}`, repairPrompt(prompt, fencedBlock(first), firstCheck.problems.slice(0, 40)))
    const secondCheck = checkAnnotation(second, episode, grammar, only)
    return secondCheck.problems.length <= firstCheck.problems.length
      ? { reply: second, check: secondCheck, repaired: true }
      : { reply: first, check: firstCheck, repaired: true }
  }

  // ---------- judging ----------

  private readAnswers(reply: unknown, questions: Question[], seat: string): SeatAnswer[] {
    const list = (reply as { answers?: { id?: string; answer?: string; quote?: string; reason?: string }[] }).answers ?? []
    return questions.map((question, index) => {
      const found = list.find(item => item.id === `Q${index + 1}`)
      const raw = found?.answer === 'yes' || found?.answer === 'no' ? found.answer : 'unsure'
      const quote = typeof found?.quote === 'string' ? found.quote : ''
      const quoteOk = quote ? quoteInSource(quote, question.source) : false
      // A "yes" has to point at the words that carry it; without them it does not count.
      const answer: Answer = raw === 'yes' && !quoteOk ? 'unsure' : raw
      return { seat, answer, quote, quoteOk, reason: found ? (found.reason ?? '') + (raw !== answer ? ' [counted as unsure: the quote is not in the turn]' : '') : 'no answer given' }
    })
  }

  private async check(questions: Question[], purpose: string): Promise<Judged[]> {
    const chunks = chunkQuestions(questions, this.options.questionsPerCall)
    const results = await Promise.all(chunks.map(async chunk => {
      const { value } = await this.askJson<unknown>('checker', 'c1', `${purpose}: ${chunk.length} statements`, checkerPrompt(chunk))
      return this.readAnswers(value, chunk, 'c1').map((answer, index): Judged => ({ question: chunk[index]!, answers: [answer], verdict: answer.answer, strength: answer.answer === 'unsure' ? 'disputed' : 'soft', by: 'checker' }))
    }))
    return results.flat()
  }

  private async arbitrate(questions: Question[]): Promise<Judged[]> {
    const chunks = chunkQuestions(questions, this.options.questionsPerCall)
    const seats = ['seat1', 'seat2', 'seat3']
    const results = await Promise.all(chunks.map(async chunk => {
      const perSeat = await Promise.all(seats.map(async seat => {
        const { value } = await this.askJson<unknown>('arbiter', seat, `rule on ${chunk.length} disputed statements`, arbiterPrompt(chunk, seat === 'seat3'))
        return this.readAnswers(value, chunk, seat)
      }))
      return chunk.map((question, index): Judged => {
        const answers = perSeat.map(list => list[index]!)
        const yes = answers.filter(answer => answer.answer === 'yes').length
        const no = answers.filter(answer => answer.answer === 'no').length
        const verdict: Answer = yes >= 2 ? 'yes' : no >= 2 ? 'no' : 'unsure'
        const strength: CaseRecord['strength'] = yes === 3 || no === 3 ? 'hard' : verdict === 'unsure' ? 'disputed' : 'soft'
        return { question, answers, verdict, strength, by: 'panel' }
      })
    }))
    return results.flat()
  }

  private toCase(judged: Judged, grammar: Grammar, seq: number, origin: CaseRecord['origin']): CaseRecord {
    return {
      id: `c${this.batch}-${seq}`, batch: this.batch, source: judged.question.source, context: judged.question.context,
      line: judged.question.line, signature: judged.question.signature, words: judged.question.words,
      verdict: judged.verdict, strength: judged.strength, by: judged.by, answers: judged.answers,
      provenance: { grammar: grammar.version, checks: CHECKS_VERSION, seats: judged.answers.map(answer => answer.seat) }, origin,
    }
  }

  // ---------- one batch ----------

  async runBatch(): Promise<'done' | 'exhausted'> {
    const started = Date.now()
    const state = this.repo.loadState()
    const pool = loadPool(this.options.poolPath)
    const fresh = pool.filter(episode => !state.used.includes(episode.source_index)).slice(0, this.options.episodesPerBatch)
    if (fresh.length === 0) return 'exhausted'
    this.batch = state.lastBatch + 1
    this.callSeq = 0
    this.calls = {}
    this.layer = 'base'
    this.layerCalls = { base: 0, rule: 0 }
    this.notes.clear()
    const dir = this.repo.batchDir(this.batch)
    let grammar = this.repo.loadGrammar()
    const grammarBefore = grammar.version
    const work = new RuleWork(this.desk())
    const episodes: Episode[] = fresh.map((episode, index) => ({
      ...episode, episode: index + 1,
      turns: episode.turns.map((turn, position) => ({ ...turn, id: `E${index + 1}.T${String(position + 1).padStart(2, '0')}` })),
    }))

    // 0. Scenes written for the game join the recorded dialogues; from here on they are annotated and judged alike.
    this.phase = 'writing scenes'
    this.layer = 'rule'
    episodes.push(...await work.pose(grammar, episodes.length + 1))
    this.layer = 'base'
    const turnCount = episodes.reduce((sum, episode) => sum + episode.turns.length, 0)
    this.repo.writeJson(`${dir}/batch.json`, { batch: this.batch, grammar: grammarBefore, rules: work.rules.version, started: new Date().toISOString(), episodes })
    this.note(`batch ${this.batch} starts with grammar v${grammarBefore} and rule set v${work.rules.version}: ${fresh.length} recorded dialogues and ${episodes.length - fresh.length} written scenes, ${turnCount} turns`)

    // 1. Two annotations of every episode, made without sight of each other.
    this.phase = 'annotating'
    const copies = ['a', 'b'] as const
    const annotated = await Promise.all(episodes.map(async episode => {
      const [a, b] = await Promise.all(copies.map(copy => this.annotate(episode, grammar, copy)))
      return { episode, a: a!, b: b! }
    }))
    for (const copy of copies) {
      this.repo.writeText(`${dir}/ann_${copy}.txt`, annotated.map(item => item[copy].check.turns).flatMap(turns => Object.values(turns).flatMap(turn => turn.lines.map(line => line.raw))).join('\n') + '\n')
    }

    // 2. Program checks: agreement by effect, and LIGHT's own action records.
    this.phase = 'checking'
    const cases = this.repo.loadCases()
    const ruled = new Map(cases.filter(record => !record.stale).map(record => [`${record.source}|${record.signature}`, record]))
    /** How each written effect was judged, for the rule work: it only asks about steps nobody refused. */
    const verdicts = new Map<string, Answer>()
    const usage = { verbs: {} as Record<string, number>, roles: {} as Record<string, number> }
    const sources: Record<string, string> = {}
    const contexts: Record<string, string> = {}
    const gapItems: GapItem[] = []
    const addGap = (item: Omit<GapItem, 'id'>): void => { gapItems.push({ ...item, id: `R${gapItems.length + 1}` }) }
    const toChecker: Question[] = []
    const toPanel: Question[] = []
    const judgedCount = { yes: 0, no: 0, disputed: 0 }
    const light = { match: 0, unmapped: 0, missing: 0 }
    const sameEffectTurns = { same: 0, compared: 0 }
    let covered = 0
    let turnAnnotations = 0
    let questionSeq = 0
    const agreement: unknown[] = []
    for (const { episode, a, b } of annotated) {
      for (const turn of episode.turns) {
        const source = turnSource(turn)
        sources[turn.id] = source
        contexts[turn.id] = turnContext(episode, turn.id)
        const sides = { a: a.check.turns[turn.id]!, b: b.check.turns[turn.id]! }
        const compared = compareTurn(sides.a, sides.b)
        agreement.push(compared)
        if (compared.comparable) { sameEffectTurns.compared++; if (compared.same) sameEffectTurns.same++ }
        let lightMissing: string | undefined
        for (const copy of copies) {
          const side = sides[copy]
          turnAnnotations++
          if (side.lines.length > 0 && side.unmapped.length === 0 && side.invalid.length === 0 && !side.effects.some(effect => effect.near)) covered++
          for (const line of side.lines) if (line.kind === 'action') countUsage(line.action, usage)
          for (const mark of side.unmapped) {
            const twin = gapItems.find(item => item.kind === 'unmapped' && item.turn === turn.id && item.episode === episode.episode && item.detail === mark.label)
            if (!twin) addGap({ kind: 'unmapped', turn: turn.id, episode: episode.episode, detail: mark.label, quote: mark.quote, annotator: copy })
          }
          for (const effect of side.effects) if (effect.near) addGap({ kind: 'near', turn: turn.id, episode: episode.episode, detail: effect.line, annotator: copy })
          for (const invalid of side.invalid) addGap({ kind: 'structure', turn: turn.id, episode: episode.episode, detail: `${invalid.raw} — ${invalid.errors.join('; ')}`, annotator: copy })
          // Only recorded dialogues carry LIGHT's own action records; a written scene has none to compare with.
          if (episode.source_index < 0) continue
          for (const [outcome, what] of [[checkLightAction(turn, side), `action: ${turn.action}`], [checkLightEmote(turn, side), `emote: ${turn.emote}`]] as const) {
            if (!outcome) continue
            light[outcome]++
            if (outcome === 'missing') lightMissing = lightMissing ? `${lightMissing}; ${what}` : what
          }
        }
        if (lightMissing) addGap({ kind: 'light_missing', turn: turn.id, episode: episode.episode, detail: [...new Set(lightMissing.split('; '))].join('; ') })
        const written = new Map<string, { effect: WrittenEffect; writers: string[] }>()
        for (const copy of copies) for (const effect of sides[copy].effects) {
          if (effect.near) continue
          const entry = written.get(effect.signature)
          if (entry) { if (!entry.writers.includes(copy)) entry.writers.push(copy) } else written.set(effect.signature, { effect, writers: [copy] })
        }
        for (const { effect, writers } of written.values()) {
          const known = ruled.get(`${source}|${effect.signature}`)
          if (known) {
            judgedCount[known.verdict === 'yes' ? 'yes' : known.verdict === 'no' ? 'no' : 'disputed']++
            verdicts.set(`${episode.episode}:${turn.id}|${effect.signature}`, known.verdict)
            continue
          }
          const question: Question = { id: `q${++questionSeq}`, turn: turn.id, episode: episode.episode, line: effect.line, signature: effect.signature, words: effect.words, source, context: contexts[turn.id]!, writers }
          if (writers.length === 2) toChecker.push(question)
          else toPanel.push(question)
        }
      }
    }
    // Episodes share turn ids only within a batch file, so sources are keyed per episode below.
    const keyed = (episode: number, turn: string): string => `${episode}:${turn}`
    this.repo.writeJson(`${dir}/checks.json`, { agreement, light, annotations: annotated.map(item => ({ episode: item.episode.episode, a: { repaired: item.a.repaired, problems: item.a.check.problems }, b: { repaired: item.b.repaired, problems: item.b.check.problems } })) })

    // 3. Effects both wrote go to the checker; effects only one wrote go to the three seats.
    this.phase = 'judging'
    const hard = cases.filter(record => record.strength === 'hard' && !record.stale && record.batch < this.batch)
    const planted: Question[] = toPanel.length > 0 ? hard.slice(-40).sort(() => Math.random() - 0.5).slice(0, this.options.plantedPerBatch).map((record, index) => ({
      id: `planted${index + 1}`, turn: `P${index + 1}`, episode: 0, line: record.line, signature: record.signature, words: record.words,
      source: record.source, context: record.context, writers: [], planted: { caseId: record.id, verdict: record.verdict },
    })) : []
    this.note(`judging: ${toChecker.length} effects written by both, ${toPanel.length} written by one${planted.length ? `, ${planted.length} planted` : ''}`)
    const [checked, ruledNow] = await Promise.all([
      toChecker.length ? this.check(toChecker, 'check effects both annotators wrote') : Promise.resolve([] as Judged[]),
      toPanel.length ? this.arbitrate([...toPanel, ...planted]) : Promise.resolve([] as Judged[]),
    ])
    let caseSeq = 0
    let split = 0
    let panelTotal = 0
    const rulings: unknown[] = []
    for (const judged of [...checked, ...ruledNow]) {
      if (judged.question.planted) {
        for (const answer of judged.answers) {
          const seat = state.seats[answer.seat] ?? { planted: 0, correct: 0 }
          seat.planted++
          if (answer.answer === judged.question.planted.verdict) seat.correct++
          state.seats[answer.seat] = seat
        }
        rulings.push({ planted: judged.question.planted, answers: judged.answers })
        continue
      }
      if (judged.by === 'panel') { panelTotal++; if (new Set(judged.answers.map(answer => answer.answer)).size > 1) split++ }
      judgedCount[judged.verdict === 'yes' ? 'yes' : judged.verdict === 'no' ? 'no' : 'disputed']++
      verdicts.set(`${judged.question.episode}:${judged.question.turn}|${judged.question.signature}`, judged.verdict)
      const record = this.toCase(judged, grammar, ++caseSeq, 'annotation')
      this.repo.saveCase(record)
      rulings.push({ case: record.id, turn: keyed(judged.question.episode, judged.question.turn), writers: judged.question.writers, line: judged.question.line, verdict: judged.verdict, strength: judged.strength, answers: judged.answers })
      if (judged.by === 'panel' && judged.strength === 'disputed') addGap({ kind: 'dispute', turn: judged.question.turn, episode: judged.question.episode, detail: `${judged.question.line} — read as: ${judged.question.words}` })
    }
    this.repo.writeJson(`${dir}/rulings.json`, rulings)

    // 3b. Rule questions: steps that were written the same by both annotators and refused by nobody are asked
    // of two predictors, and the engine answers them with the rules as they are. A step or an expected
    // reaction the base cannot write is not dropped: the question waits, what stands in its way is a gap of
    // the base that goes to the proposer before the other gaps, and the question is asked again once a patch is in.
    this.phase = 'asking rule questions'
    this.layer = 'rule'
    if (state.switches.growGrammar && state.ruleNeeds?.length) {
      work.carry(state.ruleNeeds)
      state.ruleNeeds = []
    }
    work.resume(state.waiting ?? [], state.switches.growGrammar)
    await work.measure(annotated, (episode, turn, mark) => verdicts.get(`${episode}:${turn}|${mark}`), grammar)
    this.layer = 'base'
    episodes.push(...work.extra)
    Object.assign(sources, work.sources)
    Object.assign(contexts, work.contexts)
    for (const gap of work.gaps) addGap(gap)
    // The batch's own reports on a turn whose step waits hold up that question as well.
    for (const item of gapItems) item.blocks ??= work.blocking.get(keyed(item.episode, item.turn))

    // 4. Gaps are sorted into groups; the groups that hold up rule questions, then the largest, go to the proposer one at a time.
    // The batch's patches are shared between the base and the rules by how much work each has.
    const patches = { proposed: 0, accepted: 0, rejected: 0, covered: 0 }
    const ruleWork = state.switches.growRules ? work.plan(grammar) : 0
    let slots = splitSlots(this.options.proposalsPerBatch, 0, ruleWork)
    /** Waiting questions whose gaps a patch was accepted for in this batch. */
    const revive = new Set<string>()
    if (!state.switches.growGrammar) {
      this.note('the grammar switch is off: gaps are recorded, nothing is proposed')
      this.repo.writeJson(`${dir}/gaps.json`, { items: gapItems, groups: [] })
    } else if (gapItems.length > 0) {
      this.phase = 'sorting gaps'
      // Turn ids repeat across episodes, so reports carry an episode-qualified id inside this step.
      const qualified = gapItems
      const groups = await this.triage(grammar, qualified, sources, state.pending)
      this.repo.writeJson(`${dir}/gaps.json`, { items: gapItems, groups })
      const open = proposalOrder(groups)
      const holding = open.filter(group => group.items.some(item => item.blocks)).length
      slots = splitSlots(this.options.proposalsPerBatch, open.length, ruleWork)
      const chosen = open.slice(0, slots.base)
      this.note(`gaps: ${gapItems.length} reports in ${groups.length} groups, ${holding} of them hold up rule questions; ${slots.base} base patches and ${slots.rule} rule patches this batch`)
      const settled = new Set<string>()
      const setAside: string[] = []
      const freed = (id: string): void => { for (const item of groups.find(other => other.id === id)?.items ?? []) if (item.blocks) revive.add(item.blocks) }
      for (const group of chosen) {
        if (this.stopping && this.controller.signal.aborted) break
        if (settled.has(group.id)) continue
        this.phase = `proposing for "${group.title}"`
        patches.proposed++
        try {
          const outcome = await this.propose(group, grammar, episodes, sources, contexts, open.filter(other => other.id !== group.id && !settled.has(other.id)), caseSeq)
          caseSeq = outcome.caseSeq
          this.repo.writeJson(`${dir}/patches/${group.id}.json`, outcome.record)
          if (outcome.grammar) grammar = outcome.grammar
          if (outcome.result === 'accepted') { patches.accepted++; for (const id of [group.id, ...outcome.alsoCovers]) { settled.add(id); freed(id) } }
          else if (outcome.result === 'covered') { patches.covered++; settled.add(group.id); freed(group.id) }
          else if (outcome.result === 'out_of_scope') { settled.add(group.id); work.dismiss(group.items) }
          else { patches.rejected++; group.rejected++; if (group.rejected >= 2) setAside.push(group.id) }
          this.note(`${group.id} "${group.title}": ${outcome.result}${outcome.detail ? ` — ${outcome.detail}` : ''}`)
        } catch (error) {
          if (this.controller.signal.aborted) throw error
          patches.rejected++
          group.rejected++
          this.note(`${group.id} "${group.title}": proposal failed — ${error instanceof Error ? error.message : String(error)}`)
        }
      }
      state.pending = groups.filter(group => !settled.has(group.id) && !setAside.includes(group.id)).map(group => ({ ...group, items: [] }))
      if (setAside.length) this.repo.appendLine(this.repo.path('log', 'set_aside.jsonl'), { batch: this.batch, groups: groups.filter(group => setAside.includes(group.id)).map(group => ({ id: group.id, title: group.title, note: group.note })) })
    } else this.repo.writeJson(`${dir}/gaps.json`, { items: [], groups: [] })

    // 4b. Rules. A base patch may have changed what a rule's lines mean, so the rules are read again first;
    // then the questions the rules get wrong go to the proposer, and each patch is run on every stored question.
    this.phase = 'writing rules'
    this.layer = 'rule'
    work.revalidate(grammar)
    if (revive.size > 0) {
      // The base can now write something a question waited for: the question is asked again before rules are written.
      this.phase = 'asking again the questions the base held up'
      await work.retry(revive, grammar)
      if (state.switches.growRules) slots = { ...slots, rule: Math.min(work.plan(grammar), this.options.proposalsPerBatch - patches.proposed) }
      this.phase = 'writing rules'
    }
    if (state.switches.growRules) await work.grow(grammar, slots.rule)
    else this.note('the rule switch is off: rule questions are asked and measured, no rule is written')
    this.layer = 'base'
    const carried = new Map([...(state.ruleNeeds ?? []), ...work.needs].map(need => [`${need.caseId}|${need.detail}`, need]))
    state.ruleNeeds = [...carried.values()].slice(-20)
    state.waiting = work.waitingList()

    // 5. The numbers of this batch.
    const metrics: BatchMetrics = {
      batch: this.batch, grammarBefore, grammarAfter: grammar.version,
      turns: turnCount,
      faithfulness: ratio(judgedCount.yes, judgedCount.yes + judgedCount.no), judged: judgedCount,
      lightMatch: ratio(light.match, light.match + light.unmapped + light.missing), light,
      sameEffect: ratio(sameEffectTurns.same, sameEffectTurns.compared), sameEffectTurns,
      coverage: ratio(covered, turnAnnotations) ?? 0,
      size: grammarSize(grammar), panelSplit: ratio(split, panelTotal), patches,
      calls: { ...this.calls }, seconds: Math.round((Date.now() - started) / 1000),
    }
    this.repo.writeJson(`${dir}/usage.json`, usage)
    state.lastBatch = this.batch
    state.used.push(...fresh.map(episode => episode.source_index))
    this.repo.saveState(state)

    // 6. Every few batches the manager tidies the grammar and old rulings are looked at again.
    if (state.switches.growGrammar && this.batch % this.options.managerEvery === 0) {
      this.phase = 'maintenance'
      try {
        const maintenance = await this.maintain(grammar)
        this.repo.writeJson(`${dir}/maintenance.json`, maintenance.record)
        grammar = maintenance.grammar
        metrics.grammarAfter = grammar.version
        metrics.size = grammarSize(grammar)
      } catch (error) {
        if (this.controller.signal.aborted) throw error
        this.note(`maintenance failed — ${error instanceof Error ? error.message : String(error)}`)
      }
      // The tidied base may no longer read some rules; rules nothing needs are dropped with the verbs nothing needs.
      work.revalidate(grammar)
      if (state.switches.growRules) work.tidy(grammar, this.options.managerEvery)
    }
    metrics.rule = work.finish(grammar, this.layerCalls)
    metrics.calls = { ...this.calls }
    metrics.seconds = Math.round((Date.now() - started) / 1000)
    this.repo.writeJson(`${dir}/metrics.json`, metrics)
    this.note(`batch ${this.batch} done in ${metrics.seconds}s: faithfulness ${metrics.faithfulness ?? '–'}, same effect ${metrics.sameEffect ?? '–'}, coverage ${metrics.coverage}, grammar v${grammar.version} with ${metrics.size.verbs} verbs; rule set v${metrics.rule.rulesAfter} with ${metrics.rule.rules} rules, first pass ${metrics.rule.firstPass ?? '–'} on ${metrics.rule.questions} new questions, stored ${metrics.rule.storedPass ?? '–'}`)
    return 'done'
  }

  // ---------- gaps ----------

  private async triage(grammar: Grammar, items: GapItem[], sources: Record<string, string>, pending: GapGroup[]): Promise<GapGroup[]> {
    // Reports are shown with the episode number in the turn id so that E1.T03 and E2.T03 stay apart.
    const { value } = await this.askJson<{ groups?: { id?: string | null; title?: string; layer?: string; items?: string[]; note?: string }[] }>('manager', 'triage', `sort ${items.length} gap reports into groups`, triagePrompt(grammar, items, sources, pending))
    const byId = new Map(items.map(item => [item.id, item]))
    const groups: GapGroup[] = pending.map(group => ({ ...group, items: [] }))
    let fresh = 0
    for (const raw of value.groups ?? []) {
      const members = (raw.items ?? []).map(id => byId.get(id)).filter((item): item is GapItem => item !== undefined)
      for (const item of members) byId.delete(item.id)
      const title = (raw.title ?? '').trim()
      if (members.length === 0 || !title || title.toLowerCase() === 'none') continue
      const known = raw.id ? groups.find(group => group.id === raw.id) : undefined
      if (known) { known.items.push(...members); known.seen++; continue }
      const layer: PatchLayer = raw.layer === 'list' || raw.layer === 'effects' ? raw.layer : 'grammar'
      groups.push({ id: `G${this.batch}-${++fresh}`, title, layer, note: raw.note ?? '', items: members, seen: 1, rejected: 0 })
    }
    return groups
  }

  private exampleQuestion(example: { text: string; actor: string; to?: string; emote?: string; action?: string }, line: string, grammar: Grammar, id: string, episodes: Episode[] = []): Question | undefined {
    try {
      const action = parseAction(line)
      if (checkAction(action, grammar, { listed: [] }).length > 0) return undefined
      return { id, turn: id, episode: 0, line: actionText(action), signature: signature(computeEffect(action, grammar)), words: effectWords(action, grammar), ...this.exampleSource(example, id, episodes), writers: [] }
    } catch { return undefined }
  }

  /** An example taken from a turn of the batch is shown as that turn, with the turns before it; an invented one as the proposer gave it. */
  private exampleSource(example: { text: string; actor: string; to?: string; emote?: string; action?: string }, id: string, episodes: Episode[]): { source: string; context: string } {
    const plain = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    const wanted = plain(example.text)
    if (wanted.length >= 8) {
      for (const episode of episodes) {
        const turn = episode.turns.find(item => item.actor === example.actor && plain(item.speech).includes(wanted))
        if (turn) return { source: turnSource(turn), context: turnContext(episode, turn.id) }
      }
    }
    const invented = turnSource({ id, actor: example.actor, speech: example.text, emote: example.emote || undefined, action: example.action || undefined } as Turn)
    return { source: example.to ? invented.replace(' says: ', ` says to ${example.to}: `) : invented, context: '' }
  }

  private checkExamples(candidate: Grammar, proposal: Proposal, items: PatchItems, cases: CaseRecord[]): string[] {
    const errors: string[] = []
    const positive = proposal.positive ?? []
    const negative = proposal.negative ?? []
    if (positive.length < 1) errors.push('"positive" must hold at least one example')
    if (negative.length < 1) errors.push('"negative" must hold at least one example')
    if (proposal.layer === 'list') return errors
    const fresh = new Set([...items.verbs, ...items.changedVerbs])
    let usesNew = false
    for (const example of positive) {
      if (!example.text || !example.actor) { errors.push('every positive example needs "text" and "actor"'); continue }
      if (!Array.isArray(example.lines) || example.lines.length === 0) { errors.push(`positive example "${example.text}": "lines" is empty`); continue }
      for (const line of example.lines) {
        try {
          const action = parseAction(line)
          const problems = checkAction(action, candidate, { listed: [] })
          if (action.subject !== example.actor) problems.push(`the subject must be the actor ${example.actor}`)
          if (problems.length) { errors.push(`positive line "${line}": ${problems.join('; ')}`); continue }
          computeEffect(action, candidate)
          if (line.match(/[a-z_][a-z0-9_]*(?=\()/g)?.some(verb => fresh.has(verb)) || items.roles.some(role => line.includes(`${role}=`))) usesNew = true
        } catch (error) { errors.push(`positive line "${line}" cannot be read: ${error instanceof Error ? error.message : String(error)}`) }
      }
    }
    if (positive.length > 0 && !usesNew && errors.length === 0) errors.push('no positive example uses an entry the patch adds or changes')
    for (const example of negative) {
      if (!example.text || !example.wrong) { errors.push('every negative example needs "text" and "wrong"'); continue }
      try { parseAction(example.wrong) } catch (error) { errors.push(`negative line "${example.wrong}" cannot be read: ${error instanceof Error ? error.message : String(error)}`) }
    }
    // Lines that three seats agreed on must stay writable.
    for (const record of cases) {
      if (record.strength !== 'hard' || record.verdict !== 'yes' || record.stale) continue
      try {
        if (checkAction(parseAction(record.line), candidate, { listed: [] }).length > 0) errors.push(`the patch would make the settled line "${record.line}" invalid`)
      } catch { /* a line that no longer reads is handled by maintenance */ }
    }
    return errors
  }

  private applyAccepted(candidate: Grammar, note: string): number {
    this.repo.saveGrammar(candidate, note)
    let stale = 0
    for (const record of this.repo.loadCases()) {
      if (record.stale) continue
      let current: string | undefined
      try { current = signature(computeEffect(parseAction(record.line), candidate)) } catch { current = undefined }
      if (current !== record.signature) { this.repo.saveCase({ ...record, stale: true }); stale++ }
    }
    return stale
  }

  private async propose(group: GapGroup, grammar: Grammar, episodes: Episode[], sources: Record<string, string>, contexts: Record<string, string>, others: GapGroup[], caseSeq: number): Promise<{
    result: 'accepted' | 'rejected' | 'covered' | 'out_of_scope'; detail: string; grammar?: Grammar; alsoCovers: string[]; record: unknown; caseSeq: number
  }> {
    const record: Record<string, unknown> = { group, grammar: grammar.version }
    let base = grammar
    let changed = false
    const finish = (result: 'accepted' | 'rejected' | 'covered' | 'out_of_scope', detail: string, alsoCovers: string[] = []) => ({ result, detail, grammar: changed ? base : undefined, alsoCovers, record: { ...record, result, detail }, caseSeq })
    const askProposer = async (prompt: string, purpose: string): Promise<{ proposal: Proposal; reply: string }> => {
      const { value, reply } = await this.askJson<Proposal>('proposer', 'p1', purpose, prompt)
      return { proposal: value, reply }
    }

    let prompt = proposerPrompt(base, group, sources, contexts, others)
    let { proposal, reply } = await askProposer(prompt, `propose for gap ${group.id}`)
    if (proposal.decision === 'needs_list') {
      // The list is extended first, by its own patch; then the same gap is put to the proposer again.
      const listGroup: GapGroup = { ...group, layer: 'list', title: `${group.title} — something has to be tracked first`, note: `Wanted on the list: ${proposal.needs ?? proposal.reason}. ${group.note}` }
      const listPrompt = proposerPrompt(base, listGroup, sources, contexts, [], 'list')
      const list = await askProposer(listPrompt, `propose a list entry for gap ${group.id}`)
      record.list = list.proposal
      if (list.proposal.decision !== 'patch' || list.proposal.layer !== 'list') return finish('rejected', 'a list entry was wanted but none was proposed')
      const listCheck = checkPatch(base, list.proposal)
      const listErrors = [...listCheck.errors, ...this.checkExamples(listCheck.candidate, list.proposal, listCheck.items, [])]
      if (listErrors.length) { record.listErrors = listErrors; return finish('rejected', `the list patch failed the program checks: ${listErrors[0]}`) }
      // The list entry is kept only together with the verb that uses it: it is saved when that patch is accepted, and dropped with it otherwise.
      base = { ...listCheck.candidate, version: grammar.version }
      record.listItems = [...listCheck.items.facts, ...listCheck.items.numbers]
      prompt = proposerPrompt(base, group, sources, contexts, others)
      ;({ proposal, reply } = await askProposer(prompt, `propose for gap ${group.id} after the list was extended`))
      if (proposal.decision === 'needs_list') { record.proposal = proposal; return finish('rejected', 'asked for a list entry twice') }
    }
    record.proposal = proposal

    if (proposal.decision === 'out_of_scope') return finish('out_of_scope', proposal.reason ?? '')
    if (proposal.decision === 'covered') {
      // The proposer says the base can already write these turns: its lines become examples once a checker upholds them.
      const turn = group.items[0]?.turn
      const questions = (proposal.lines ?? []).map((line, index) => {
        const subject = /^\s*([a-z]+:[a-z0-9_']+)\s*:/.exec(line)?.[1] ?? ''
        return turn ? this.exampleQuestion({ text: sources[turn]?.replace(/^.*? says: "(.*?)"(?: \|.*)?$/, '$1') ?? '', actor: subject }, line, base, `cov${index + 1}`) : undefined
      }).filter((question): question is Question => question !== undefined)
      if (questions.length === 0) return finish('covered', `${proposal.reason ?? ''} (no usable line given)`)
      const judged = await this.check(questions.map(question => ({ ...question, source: sources[turn!] ?? question.source, context: contexts[turn!] ?? '' })), `check lines the proposer says already cover gap ${group.id}`)
      record.covered = judged.map(item => ({ line: item.question.line, verdict: item.verdict }))
      const upheld = judged.filter(item => item.verdict === 'yes')
      if (upheld.length === 0) return finish('rejected', 'said to be covered, but the checker did not find the given lines in the turn')
      const next = structuredClone(base)
      next.version = base.version + 1
      for (const item of upheld) {
        const verb = next.verbs.find(entry => entry.name === parseAction(item.question.line).verb)
        const text = (sources[turn!] ?? '').replace(/^(.*?) says: "(.*?)"(?: \|.*)?$/, '"$2" ($1)')
        if (verb && verb.examples.length < 3 && !verb.examples.some(example => example.line === item.question.line)) verb.examples.push({ text, line: item.question.line })
      }
      this.applyAccepted(next, `examples added for ${group.id} (already covered)`)
      base = next
      changed = true
      return finish('covered', proposal.reason ?? '')
    }
    if (proposal.decision !== 'patch') return finish('rejected', `unknown decision "${String(proposal.decision)}"`)

    // Static check, with one round of repair by the proposer.
    const cases = this.repo.loadCases()
    let check = checkPatch(base, proposal)
    let errors = [...check.errors, ...(check.errors.length ? [] : this.checkExamples(check.candidate, proposal, check.items, cases))]
    if (errors.length) {
      record.firstErrors = errors
      ;({ proposal, reply } = await askProposer(proposerRepairPrompt(prompt, JSON.stringify(proposal, null, 1), errors.slice(0, 20)), `repair the patch for gap ${group.id}`))
      record.proposal = proposal
      if (proposal.decision !== 'patch') return finish('rejected', 'the repaired answer is not a patch')
      check = checkPatch(base, proposal)
      errors = [...check.errors, ...(check.errors.length ? [] : this.checkExamples(check.candidate, proposal, check.items, cases))]
      if (errors.length) { record.errors = errors; return finish('rejected', `failed the program checks: ${errors[0]}`) }
    }
    void reply
    const { candidate, items } = check
    record.items = items
    const added = [...(record.listItems as string[] | undefined ?? []), ...items.facts, ...items.numbers, ...items.verbs, ...items.roles.filter(role => !items.verbs.length), ...items.changedVerbs.map(verb => `${verb}*`)].join(', ')
    const alsoCovers = (proposal.also_covers ?? []).filter(id => others.some(other => other.id === id))

    if (proposal.layer === 'list') {
      this.applyAccepted(candidate, `list patch for ${group.id}: ${added}`)
      base = candidate
      changed = true
      return finish('accepted', `list: ${added}`, alsoCovers)
    }

    // Dynamic check: two fresh annotators rewrite the gap turns with the candidate base.
    const fresh = new Set([...items.verbs, ...items.changedVerbs])
    const usesNew = (effect: WrittenEffect): boolean => effect.verbs.some(verb => fresh.has(verb)) || items.roles.some(role => effect.line.includes(`${role}=`))
    const byEpisode = new Map<number, string[]>()
    for (const item of group.items) {
      const turns = byEpisode.get(item.episode) ?? []
      if (!turns.includes(item.turn) && turns.length < 6) turns.push(item.turn)
      byEpisode.set(item.episode, turns)
    }
    const questions: Question[] = []
    let adopted = 0
    let total = 0
    const reannotated: unknown[] = []
    await Promise.all([...byEpisode].map(async ([number, turns]) => {
      const episode = episodes.find(item => item.episode === number)
      if (!episode) return
      const results = await Promise.all(['a', 'b'].map(copy => this.annotate(episode, candidate, copy, turns)))
      for (const turn of turns) {
        const seen = new Set<string>()
        for (const [index, result] of results.entries()) {
          const side = result.check.turns[turn]
          if (!side) continue
          total++
          const withNew = side.effects.filter(usesNew)
          if (withNew.length > 0) adopted++
          reannotated.push({ episode: number, turn, copy: index === 0 ? 'a' : 'b', lines: side.lines.map(line => line.raw), usesNew: withNew.length > 0 })
          for (const effect of withNew) {
            if (seen.has(effect.signature)) continue
            seen.add(effect.signature)
            const source = turnSource(episode.turns.find(item => item.id === turn)!)
            questions.push({ id: `v${questions.length + 1}`, turn, episode: number, line: effect.line, signature: effect.signature, words: effect.words, source, context: turnContext(episode, turn), writers: [] })
          }
        }
      }
    }))
    const positives = (proposal.positive ?? []).flatMap((example, index) => example.lines.map((line, position) => this.exampleQuestion(example, line, candidate, `pos${index + 1}_${position + 1}`, episodes))).filter((question): question is Question => question !== undefined)
    const negatives = (proposal.negative ?? []).map((example, index) => this.exampleQuestion(example, example.wrong, candidate, `neg${index + 1}`, episodes)).filter((question): question is Question => question !== undefined)
    const judged = await this.check([...questions, ...positives, ...negatives], `check lines written with the candidate patch for gap ${group.id}`)
    const of = (list: Question[]): Judged[] => judged.filter(item => list.some(question => question.id === item.question.id))
    const share = (list: Judged[]): number => { const yes = list.filter(item => item.verdict === 'yes').length; const no = list.filter(item => item.verdict === 'no').length; return yes + no > 0 ? yes / (yes + no) : 0 }
    const adoption = total > 0 ? adopted / total : 0
    const upheld = share(of(questions))
    const positivesUpheld = share(of(positives))
    const negativesRefused = of(negatives).filter(item => item.verdict !== 'yes').length
    record.verification = { reannotated, adoption, upheld, positivesUpheld, negativesRefused, negatives: negatives.length, answers: judged.map(item => ({ id: item.question.id, line: item.question.line, words: item.question.words, verdict: item.verdict, reason: item.answers[0]?.reason })) }
    const needAdoption = proposal.layer === 'grammar'
    const failures: string[] = []
    if (needAdoption && adoption < this.options.adoptThreshold) failures.push(`only ${adopted} of ${total} fresh annotations of the gap turns used the new entries`)
    if (of(questions).length > 0 && upheld < this.options.upholdThreshold) failures.push(`the checker upheld ${Math.round(upheld * 100)}% of the new lines`)
    if (positives.length > 0 && positivesUpheld < 0.5) failures.push('the checker did not uphold the patch\'s own positive examples')
    if (failures.length) return { ...finish('rejected', failures.join('; ')), caseSeq }

    // Rulings on lines of a rejected patch are not kept as cases: their verbs never entered the grammar. They stay in the patch record.
    for (const item of judged) {
      const origin: CaseRecord['origin'] = item.question.id.startsWith('pos') ? 'patch-positive' : item.question.id.startsWith('neg') ? 'patch-negative' : 'annotation'
      this.repo.saveCase({ ...this.toCase(item, candidate, ++caseSeq, origin), provenance: { grammar: candidate.version, checks: CHECKS_VERSION, seats: ['c1'] } })
    }

    for (const item of of(positives).filter(entry => entry.verdict === 'yes')) {
      const example = (proposal.positive ?? []).find(entry => entry.lines.some(line => { try { return actionText(parseAction(line)) === item.question.line } catch { return false } }))
      for (const name of fresh) {
        const verb = candidate.verbs.find(entry => entry.name === name)
        if (verb && example && verb.examples.length < 2 && new RegExp(`(^|[^a-z0-9_])${name}\\(`).test(item.question.line) && !verb.examples.some(entry => entry.line === item.question.line)) {
          verb.examples.push({ text: `"${example.text}" (${example.actor.split(':')[1]?.replaceAll('_', ' ')})`, line: item.question.line })
        }
      }
    }
    const stale = this.applyAccepted(candidate, `${proposal.layer} patch for ${group.id}: ${added}`)
    base = candidate
    changed = true
    return { ...finish('accepted', `${added} (v${candidate.version}; adoption ${adopted}/${total}, upheld ${Math.round(upheld * 100)}%${stale ? `; ${stale} earlier rulings to be looked at again` : ''})`, alsoCovers), caseSeq }
  }

  // ---------- maintenance ----------

  private async maintain(grammar: Grammar): Promise<{ grammar: Grammar; record: unknown }> {
    const cases = this.repo.loadCases()
    const rows: UsageRow[] = grammar.verbs.map(verb => ({ name: verb.name, uses: 0, lastBatch: 0, inCases: cases.filter(record => !record.stale && record.verdict === 'yes' && new RegExp(`(^|[^a-z0-9_])${verb.name}\\(`).test(record.line)).length }))
    for (let batch = 1; batch <= this.batch; batch++) {
      const usage = this.repo.readJson<{ verbs: Record<string, number> }>(`${this.repo.batchDir(batch)}/usage.json`, { verbs: {} })
      for (const row of rows) if (usage.verbs[row.name]) { row.uses += usage.verbs[row.name]!; row.lastBatch = batch }
    }
    const { value } = await this.askJson<{ merge?: { keep: string; drop: string; why?: string }[]; remove?: { verb: string; why?: string }[] }>('manager', 'tidy', 'look for verbs to merge or remove', managerPrompt(grammar, rows, this.batch))
    const next = structuredClone(grammar)
    const applied: string[] = []
    const refused: string[] = []
    const drop = (name: string): void => {
      next.verbs = next.verbs.filter(verb => verb.name !== name)
      delete next.effects[name]
    }
    const shape = (name: string): string => {
      const verb = next.verbs.find(item => item.name === name)
      const effect = next.effects[name]
      if (!verb || !effect) return name
      const rename = (template: string): string => { const index = verb.roles.findIndex(role => `$${role.name}` === template); return index >= 0 ? `$${index}` : template }
      return canonical({ kinds: verb.roles.map(role => next.roles.find(item => item.name === role.name)?.kinds), event: effect.event && { name: effect.event.name, args: effect.event.args.map(rename) }, memory: effect.memory.map(rename), changes: effect.changes.map(op => ({ ...op, of: rename(op.of), value: rename(op.value), toward: op.toward && rename(op.toward) })) })
    }
    for (const merge of value.merge ?? []) {
      if (!next.verbs.some(verb => verb.name === merge.keep) || !next.verbs.some(verb => verb.name === merge.drop) || merge.keep === merge.drop) { refused.push(`merge ${merge.drop} into ${merge.keep}: no such pair`); continue }
      if (shape(merge.keep) !== shape(merge.drop)) { refused.push(`merge ${merge.drop} into ${merge.keep}: their effects differ, so rules can tell them apart`); continue }
      drop(merge.drop)
      applied.push(`merged ${merge.drop} into ${merge.keep}`)
    }
    for (const removal of value.remove ?? []) {
      const row = rows.find(item => item.name === removal.verb)
      if (!row || !next.verbs.some(verb => verb.name === removal.verb)) { refused.push(`remove ${removal.verb}: no such verb`); continue }
      if (row.inCases > 0) { refused.push(`remove ${removal.verb}: stored rulings rely on it`); continue }
      if (row.lastBatch > this.batch - this.options.managerEvery) { refused.push(`remove ${removal.verb}: it was used recently`); continue }
      if (next.verbs.some(verb => verb.name !== removal.verb && verb.examples.some(example => example.line.includes(`${removal.verb}(`)))) { refused.push(`remove ${removal.verb}: another verb's example uses it`); continue }
      drop(removal.verb)
      applied.push(`removed ${removal.verb}`)
    }
    // A list entry that no verb's effect touches cannot matter to any rule; the seed's own entries stay.
    const seed = seedGrammar().state
    const touched = new Set(Object.values(next.effects).flatMap(effect => effect.changes.map(change => change.target)))
    const idle = [...next.state.facts, ...next.state.numbers].filter(entry => !touched.has(entry.name) && ![...seed.facts, ...seed.numbers].some(item => item.name === entry.name)).map(entry => entry.name)
    if (idle.length) {
      next.state.facts = next.state.facts.filter(entry => !idle.includes(entry.name))
      next.state.numbers = next.state.numbers.filter(entry => !idle.includes(entry.name))
      applied.push(`dropped unused list entries ${idle.join(', ')}`)
    }
    if (applied.length) {
      next.roles = next.roles.filter(role => next.verbs.some(verb => verb.roles.some(item => item.name === role.name)))
      next.version = grammar.version + 1
      this.applyAccepted(next, `maintenance: ${applied.join('; ')}`)
      this.note(`maintenance: ${applied.join('; ')} (v${next.version})`)
    }

    // Rulings that a later patch touched, and a small sample of old ones, are put to the seats again.
    const current = applied.length ? next : grammar
    const all = this.repo.loadCases()
    const readable = (record: CaseRecord): boolean => { try { return checkAction(parseAction(record.line), current, { listed: [] }).length === 0 } catch { return false } }
    const stale = all.filter(record => record.stale && record.origin === 'annotation' && readable(record)).slice(0, 6)
    const sample = all.filter(record => !record.stale && record.by === 'panel' && record.batch < this.batch).sort(() => Math.random() - 0.5).slice(0, 3)
    const again: { record: CaseRecord; question: Question }[] = []
    for (const record of [...stale, ...sample]) {
      try {
        const action = parseAction(record.line)
        if (checkAction(action, current, { listed: [] }).length > 0) continue
        again.push({ record, question: { id: record.id, turn: record.id, episode: 0, line: record.line, signature: signature(computeEffect(action, current)), words: effectWords(action, current), source: record.source, context: record.context, writers: [] } })
      } catch { /* the line can no longer be read with this grammar; it stays stale */ }
    }
    let overturned = 0
    const reruled: unknown[] = []
    if (again.length) {
      const judged = await this.arbitrate(again.map(item => item.question))
      for (const item of judged) {
        const old = again.find(entry => entry.record.id === item.question.id)!.record
        const changedVerdict = old.verdict !== item.verdict
        if (changedVerdict && !old.stale) overturned++
        this.repo.saveCase({ ...old, signature: item.question.signature, words: item.question.words, verdict: item.verdict, strength: item.strength, by: 'panel', answers: item.answers, stale: false, provenance: { grammar: current.version, checks: CHECKS_VERSION, seats: item.answers.map(answer => answer.seat) } })
        reruled.push({ case: old.id, was: old.verdict, now: item.verdict, strength: item.strength, wasStale: old.stale === true })
      }
      this.note(`maintenance: ${again.length} rulings looked at again, ${overturned} of the ${sample.length} sampled ones changed`)
    }
    return { grammar: current, record: { suggestions: value, applied, refused, reruled, overturnedShare: ratio(overturned, sample.length) } }
  }
}
