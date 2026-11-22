// The rule work of a batch: questions, expectations, what the engine answers, and rule patches.
// It is not a run of its own: the scheduler calls these steps from inside the one batch, between
// its own steps, and the same batch's base patches and rule patches see each other's results.

import { compareTurn, turnSource, type AnnotationCheck, type TurnAnnotation, type WrittenEffect } from './checks.ts'
import { canonical, computeEffect, signature } from './effects.ts'
import { checkRule, itemShows, reactionWords, runCase, sameItem, worldWords, type CaseRun } from './engine.ts'
import { parseAction } from './parse.ts'
import { proposerRepairPrompt } from './prompts.ts'
import type { Repository } from './repo.ts'
import { FINDING, alternativesNote, fittingPrompt, poserPrompt, predictorPrompt, ruleProposerPrompt, testerPrompt, type FittingQuestion, type RuleSituation, type SceneWords } from './rule_prompts.ts'
import type { Answer, Episode, Expectation, ExpectedItem, GapItem, Grammar, Outcome, Prediction, Question, ReactionWords, RoleName, Rule, RuleCase, RuleMetrics, RulePatch, RuleSet, Turn, WaitingQuestion, WaitingReport } from './types.ts'

/** What the scheduler lends to the rule work: model calls, annotation, the repository and the log. */
export interface Desk {
  readonly repo: Repository
  readonly batch: number
  readonly options: { stepsPerEpisode: number; imaginedPerBatch: number; questionsPerCall: number }
  ask(role: RoleName, copy: string, purpose: string, prompt: string): Promise<string>
  askJson<T>(role: RoleName, copy: string, purpose: string, prompt: string): Promise<{ value: T; reply: string }>
  annotate(episode: Episode, grammar: Grammar, copy: string, only?: string[], note?: string): Promise<{ check: AnnotationCheck }>
  /** Asks the checker whether each line says what its turn says. */
  check(questions: Question[], purpose: string): Promise<{ question: Question; verdict: Answer }[]>
  /** A note that goes with every later annotation of this episode. */
  setNote(episode: number, note: string): void
  note(message: string): void
  aborted(): boolean
}

export interface AnnotatedEpisode { episode: Episode; a: { check: AnnotationCheck }; b: { check: AnnotationCheck } }
export interface RuleNeed { detail: string; caseId: string }
export type Verdict = (episode: number, turn: string, signature: string) => Answer | undefined

type Mini = ReactionWords
interface Statement { from: string; kind: 'preferred' | 'must' | 'mustNot'; mini: Mini; turn: string; item: ExpectedItem; tracked: boolean }
interface Conflict { item: ExpectedItem; against: ExpectedItem[] }
interface Step {
  origin: 'light' | 'imagined'
  focus: string
  episode: Episode
  /** Position of the step's turn in the episode. */
  index: number
  player: string
  npc: string
  stepLines: string[]
  history: RuleCase['history']
  /** LIGHT only: the turn that really followed, and its lines when it could be written. */
  real?: Turn
  realLines: string[]
  /** Set when the step is a waiting question asked again. */
  waiting?: WaitingQuestion
  /** What the predictors said the first time; they are not asked again. */
  predictions?: Prediction[]
}
interface Prepared { step: Step; scene: SceneWords; predictions: Prediction[]; statements: Statement[]; expectation: Expectation; conflicts: Conflict[]; missed: boolean; reports: WaitingReport[] }

/** A waiting question is given up after its gaps were put to the base this often, or after this many fruitless retries. */
const RAISE_LIMIT = 4
const TRY_LIMIT = 3
/** Waiting questions asked again per batch, and kept from batch to batch, at most. */
const RETRY_LIMIT = 6
const WAITING_LIMIT = 12

const text = (value: unknown): string => typeof value === 'string' ? value.trim() : ''

function slug(value: string): string {
  return value.toLowerCase().replace(/^(a|an|the|some)\s+/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

function turnId(episode: number, position: number): string {
  return `E${episode}.T${String(position).padStart(2, '0')}`
}

function ratio(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 1000) / 1000 : null
}

function mini(raw: unknown): Mini | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const entry = raw as Record<string, unknown>
  const made = { speech: text(entry.speech), emote: text(entry.emote), action: text(entry.action) }
  return made.speech || made.emote || made.action ? made : undefined
}

function miniWords(entry: Mini): string {
  return [entry.speech && `says "${entry.speech}"`, entry.emote && `emote: ${entry.emote}`, entry.action && `action: ${entry.action}`].filter(Boolean).join(' | ')
}

/** The lines of a turn that was written completely: no mark, no invalid line, no near fit. */
function writable(entry: TurnAnnotation | undefined): string[] | undefined {
  if (!entry || entry.effects.length === 0 || entry.unmapped.length > 0 || entry.invalid.length > 0 || entry.effects.some(effect => effect.near)) return undefined
  return entry.effects.map(effect => effect.line)
}

/** The predictors' statements in a fixed order; waiting questions point at them by position. */
function said(predictions: Prediction[]): { from: string; kind: Statement['kind']; mini: Mini }[] {
  return predictions.flatMap(prediction => [
    ...(prediction.preferred ? [{ from: prediction.copy, kind: 'preferred' as const, mini: prediction.preferred }] : []),
    ...prediction.must.map(entry => ({ from: prediction.copy, kind: 'must' as const, mini: entry })),
    ...prediction.mustNot.map(entry => ({ from: prediction.copy, kind: 'mustNot' as const, mini: entry })),
  ])
}

/** What stands in the way of one turn, as reports for the base. */
function turnReports(position: number, sides: (TurnAnnotation | undefined)[]): WaitingReport[] {
  const reports: WaitingReport[] = []
  const add = (report: WaitingReport): void => { if (!reports.some(other => other.kind === report.kind && other.detail === report.detail)) reports.push(report) }
  for (const side of sides) {
    if (!side) continue
    for (const mark of side.unmapped) add({ kind: 'unmapped', position, detail: mark.label, quote: mark.quote })
    for (const effect of side.effects) if (effect.near) add({ kind: 'near', position, detail: effect.line })
    for (const invalid of side.invalid) add({ kind: 'structure', position, detail: `${invalid.raw} — ${invalid.errors.join('; ')}` })
  }
  return reports
}

/** Reports for a step two annotators did not write alike; when neither marked anything, the difference itself is the report. */
function stepReports(position: number, a: TurnAnnotation | undefined, b: TurnAnnotation | undefined, refused: string[]): WaitingReport[] {
  const reports = turnReports(position, [a, b])
  if (reports.length > 0) return reports
  const lines = (side: TurnAnnotation | undefined): string => side?.effects.map(effect => effect.line).join(' ; ') || '(nothing)'
  return [{ kind: 'blocked_step', position, detail: refused.length > 0
    ? `a reader found that the line "${refused[0]}" does not say what the turn says`
    : `one annotator wrote "${lines(a)}", the other "${lines(b)}"` }]
}

function expectationSize(expectation: Expectation): number {
  return expectation.must.length + expectation.allowed.length + expectation.mustNot.length
}

function readPrediction(value: unknown, copy: string): Prediction {
  const raw = (value ?? {}) as Record<string, unknown>
  const list = (entry: unknown): Mini[] => (Array.isArray(entry) ? entry : []).map(mini).filter((item): item is Mini => item !== undefined).slice(0, 2)
  const nothing = raw.nothing === true
  return { copy, preferred: nothing ? undefined : mini(raw.preferred), must: nothing ? [] : list(raw.must), mustNot: nothing ? [] : list(raw.must_not), nothing, why: text(raw.why) }
}

function itemIds(raw: unknown, limit: number): string[] {
  const ids = (Array.isArray(raw) ? raw : []).map(entry => slug(text(entry).replace(/^item:/, ''))).filter(Boolean).map(name => `item:${name}`)
  return [...new Set(ids)].slice(0, limit)
}

function readTurns(raw: unknown, number: number, actorOf: (name: string) => string | undefined): Turn[] | undefined {
  const turns: Turn[] = []
  for (const [index, entry] of (Array.isArray(raw) ? raw : []).entries()) {
    const fields = (entry ?? {}) as Record<string, unknown>
    const actor = actorOf(text(fields.actor))
    if (!actor) return undefined
    const turn: Turn = { id: turnId(number, index + 1), actor, speech: text(fields.speech), emote: text(fields.emote) || null, action: text(fields.action) || null }
    if (!turn.speech && !turn.emote && !turn.action) return undefined
    turns.push(turn)
  }
  return turns
}

/** Turns a scene as the poser wrote it into an episode; undefined when it does not have the asked form. */
function sceneEpisode(raw: unknown, number: number): { episode: Episode; focus: string } | undefined {
  const scene = (raw ?? {}) as Record<string, unknown>
  const characters = (Array.isArray(scene.characters) ? scene.characters : []).map(entry => {
    const fields = (entry ?? {}) as Record<string, unknown>
    return { name: text(fields.name).toLowerCase(), id: `char:${slug(text(fields.name))}`, persona: text(fields.persona) }
  }).filter(character => character.id.length > 5)
  if (characters.length !== 2 || characters[0]!.id === characters[1]!.id) return undefined
  const turns = readTurns(scene.turns, number, name => characters.find(character => character.name === name.toLowerCase() || character.id === name || character.id === `char:${slug(name)}`)?.id)
  if (!turns || turns.length < 2 || turns.at(-1)!.actor !== characters[0]!.id) return undefined
  const place = (scene.place ?? {}) as Record<string, unknown>
  const name = text(place.name) || 'a place'
  return {
    focus: text(scene.focus) || 'a scene written for the game',
    episode: {
      episode: number, source_index: -1,
      setting: { id: `loc:${slug(name) || 'place'}`, name, description: text(place.description) },
      personas: Object.fromEntries(characters.map(character => [character.id, character.persona])),
      chars: characters.map(character => character.id), items: itemIds(scene.items, 3), turns,
    },
  }
}

/**
 * Puts the statements of two predictors together. What one requires and the other also shows is
 * required; what only one gives is fitting but not required; everything either rules out is ruled out.
 * Where one would do what the other rules out, the pair is returned for the seats to settle.
 */
function merge(statements: Statement[], grammar: Grammar): { must: ExpectedItem[]; allowed: ExpectedItem[]; mustNot: ExpectedItem[]; conflicts: Conflict[] } {
  const written = statements.filter(statement => statement.item.lines.length > 0)
  const must: ExpectedItem[] = []
  let allowed: ExpectedItem[] = []
  const mustNot: ExpectedItem[] = []
  const add = (list: ExpectedItem[], item: ExpectedItem): void => {
    const twin = list.find(other => sameItem(other, item, grammar))
    if (twin) { for (const from of item.from) if (!twin.from.includes(from)) twin.from.push(from) } else list.push({ ...item, from: [...item.from] })
  }
  for (const statement of written) {
    if (statement.kind === 'mustNot') add(mustNot, statement.item)
    else if (statement.kind === 'must' && written.some(other => other.from !== statement.from && other.kind !== 'mustNot' && itemShows(other.item, statement.item, grammar))) add(must, statement.item)
    else add(allowed, statement.item)
  }
  allowed = allowed.filter(item => !must.some(required => sameItem(required, item, grammar)))
  const conflicts = [...must, ...allowed].map(item => ({ item, against: mustNot.filter(not => itemShows(item, not, grammar)) })).filter(conflict => conflict.against.length > 0)
  return { must, allowed, mustNot, conflicts }
}

function drop(list: ExpectedItem[], item: ExpectedItem): void {
  const index = list.indexOf(item)
  if (index >= 0) list.splice(index, 1)
}

/** Applies a ruling on "is this a fitting thing to do": yes keeps the act and lifts the ban, no does the opposite, unsure removes both. */
function settle(expectation: Expectation, conflict: Conflict, answer: Answer): void {
  if (answer !== 'yes') { drop(expectation.must, conflict.item); drop(expectation.allowed, conflict.item) }
  if (answer !== 'no') for (const not of conflict.against) drop(expectation.mustNot, not)
}

export class RuleWork {
  rules: RuleSet
  cases: RuleCase[]
  /** Episodes made up here whose turns carry gap reports; the proposer's check re-annotates them. */
  readonly extra: Episode[] = []
  readonly gaps: Omit<GapItem, 'id'>[] = []
  readonly sources: Record<string, string> = {}
  readonly contexts: Record<string, string> = {}
  /** What this batch's rule work found missing in the base; handed to the next batch. */
  readonly needs: RuleNeed[] = []
  /** Turns of this batch's own episodes that hold up a question, as `episode:turn` -> the waiting question's id. */
  readonly blocking = new Map<string, string>()
  /** Questions the base cannot write in full yet; kept from batch to batch. */
  private waiting: WaitingQuestion[] = []
  private readonly wait = { before: 0, added: 0, retried: 0, entered: 0, resolved: 0, dropped: 0 }
  private waitSeq = 0
  private growing = true
  private readonly desk: Desk
  private readonly focus = new Map<number, string>()
  private readonly fresh: Outcome[] = []
  private readonly record: { questions: unknown[]; dropped: string[]; retries: unknown[] } = { questions: [], dropped: [], retries: [] }
  private readonly rulesBefore: number
  private pseudo = 100
  private caseSeq = 0
  private neighbourSeq = 0
  private ruleSeq = 0
  private patchSeq = 0
  private blocked = 0
  private unwritable = 0
  private invalidated = 0
  private sameEffectGaps = 0
  private readonly predictorMiss = { missed: 0, of: 0 }
  private readonly patches = { proposed: 0, accepted: 0, rejected: 0, needsBase: 0 }
  private readonly neighbours = { asked: 0, fit: 0 }

  constructor(desk: Desk) {
    this.desk = desk
    this.rules = desk.repo.loadRules()
    this.cases = desk.repo.loadRuleCases()
    this.rulesBefore = this.rules.version
  }

  private get dir(): string { return this.desk.repo.batchDir(this.desk.batch) }

  /** Runs a question; a rule set or question the engine cannot run counts as unreadable. */
  private run(question: RuleCase, grammar: Grammar, rules: RuleSet): CaseRun | undefined {
    try { return runCase(question, grammar, rules) } catch { return undefined }
  }

  // ---------- questions ----------

  /** Scenes written for the game, as episodes numbered from `first`. They are annotated with the rest of the batch. */
  async pose(grammar: Grammar, first: number): Promise<Episode[]> {
    const count = this.desk.options.imaginedPerBatch
    if (count <= 0) return []
    const earlier = [...new Set(this.cases.filter(question => question.origin === 'imagined').map(question => question.focus))].slice(-30)
    try {
      const { value } = await this.desk.askJson<{ scenes?: unknown[] }>('poser', 'p', `write ${count} scenes`, poserPrompt(count, grammar, earlier))
      const episodes: Episode[] = []
      for (const raw of (Array.isArray(value.scenes) ? value.scenes : []).slice(0, count)) {
        const made = sceneEpisode(raw, first + episodes.length)
        if (!made) { this.record.dropped.push('a written scene did not have the asked form'); continue }
        this.focus.set(made.episode.episode, made.focus)
        episodes.push(made.episode)
      }
      return episodes
    } catch (error) {
      if (this.desk.aborted()) throw error
      this.desk.note(`no scenes were written — ${error instanceof Error ? error.message : String(error)}`)
      return []
    }
  }

  /** What earlier rule work found missing in the base becomes gap reports on the turn it was found at. */
  carry(needs: RuleNeed[]): void {
    for (const need of needs) {
      const question = this.cases.find(item => item.id === need.caseId)
      if (!question || question.turns.length === 0) continue
      const number = ++this.pseudo
      const turns = question.turns.map((turn, position) => ({ ...turn, id: turnId(number, position + 1) }))
      this.extra.push({ episode: number, source_index: -1, setting: question.setting, personas: question.personas, chars: question.chars, items: question.items, turns })
      const last = turns.at(-1)!
      this.sources[last.id] = turnSource(last)
      this.contexts[last.id] = turns.slice(-4, -1).map(turnSource).join('\n')
      this.gaps.push({ kind: 'rule_needs', turn: last.id, episode: number, detail: need.detail })
    }
  }

  // ---------- questions the base holds up ----------

  /** The questions that wait, for the scheduler to keep; the oldest are given up when there are too many. */
  waitingList(): WaitingQuestion[] {
    while (this.waiting.length > WAITING_LIMIT) this.release(this.waiting[0]!, 'dropped', 'too many questions wait')
    return this.waiting
  }

  /**
   * Takes over the questions that waited when the batch began and puts their gaps to the base again.
   * `growing` is false when the base may not be changed in this batch: the gaps are recorded, nothing is counted.
   */
  resume(waiting: WaitingQuestion[], growing: boolean): void {
    this.growing = growing
    this.waiting = waiting.map(entry => structuredClone(entry))
    this.wait.before = this.waiting.length
    for (const entry of [...this.waiting]) {
      if (growing && (entry.raised >= RAISE_LIMIT || entry.tries >= TRY_LIMIT)) {
        this.release(entry, 'dropped', entry.tries >= TRY_LIMIT ? `asked again ${entry.tries} times and still not written` : `its gaps were put to the base ${entry.raised} times without a patch`)
        continue
      }
      this.raise(entry)
    }
  }

  /** Writes a waiting question's scene as an episode of this batch and reports its gaps on it, marked as holding up the question. */
  private raise(entry: WaitingQuestion): void {
    if (this.growing) entry.raised++
    if (entry.reports.length === 0) return
    const number = ++this.pseudo
    const scene = entry.turns.map((turn, index) => ({ ...turn, id: turnId(number, index + 1) }))
    const stated: Turn[] = said(entry.predictions ?? []).map((statement, index) => ({ id: turnId(number, scene.length + index + 1), actor: entry.npc, speech: statement.mini.speech, emote: statement.mini.emote || null, action: statement.mini.action || null }))
    const turns = [...scene, ...stated]
    let reported = false
    for (const report of entry.reports) {
      const turn = turns[report.position]
      if (!turn) continue
      const before = report.position < scene.length ? scene.slice(Math.max(0, report.position - 3), report.position) : scene.slice(-3)
      this.sources[turn.id] = turnSource(turn)
      this.contexts[turn.id] = before.map(turnSource).join('\n')
      this.gaps.push({ kind: report.kind, turn: turn.id, episode: number, detail: report.detail, quote: report.quote, annotator: 'x', blocks: entry.id })
      reported = true
    }
    if (!reported) return
    this.extra.push({ episode: number, source_index: -1, setting: entry.setting, personas: entry.personas, chars: entry.chars, items: entry.items, turns })
    if (stated.length > 0) this.desk.setNote(number, alternativesNote(entry.npc, scene.at(-1)!.id, stated.map(turn => turn.id)))
  }

  /** Puts a question on the waiting list, or updates the entry it came from. */
  private hold(step: Step, reason: WaitingQuestion['reason'], reports: WaitingReport[], grammar: Grammar, more: { predictions?: Prediction[]; caseId?: string } = {}): WaitingQuestion {
    const fields = { reason, reports, grammar: grammar.version, stepLines: reason === 'step' ? undefined : step.stepLines, history: reason === 'step' ? undefined : step.history, realLines: reason === 'step' ? undefined : step.realLines, predictions: more.predictions ?? step.predictions, caseId: more.caseId }
    if (step.waiting) {
      // An entry that got further starts its count afresh; the limits are for entries nothing moves.
      const further = step.waiting.reason !== reason || reports.length < step.waiting.reports.length
      Object.assign(step.waiting, fields)
      if (further) { step.waiting.tries = 0; step.waiting.raised = 0 }
      return step.waiting
    }
    const made: WaitingQuestion = {
      id: `w${this.desk.batch}-${++this.waitSeq}`, batch: this.desk.batch, origin: step.origin, focus: step.focus,
      setting: step.episode.setting, personas: step.episode.personas, chars: step.episode.chars, items: step.episode.items,
      turns: step.episode.turns.slice(0, step.index + 1), player: step.player, npc: step.npc, real: step.real,
      raised: 0, tries: 0, ...fields,
    }
    this.waiting.push(made)
    this.wait.added++
    return made
  }

  private release(entry: WaitingQuestion, how: 'resolved' | 'dropped', why = ''): void {
    const index = this.waiting.indexOf(entry)
    if (index < 0) return
    this.waiting.splice(index, 1)
    this.wait[how]++
    if (how === 'dropped') {
      this.record.dropped.push(`${entry.id}: no longer waited for — ${why}`)
      this.desk.note(`${entry.id} (${entry.focus}) is no longer waited for — ${why}`)
    }
  }

  /**
   * Reports the base decided not to act on (out of scope) are taken off the waiting questions.
   * A stored question with nothing left to wait for is complete; a question that never reached the engine is given up.
   */
  dismiss(items: GapItem[]): void {
    for (const item of items) {
      const entry = item.blocks ? this.waiting.find(other => other.id === item.blocks) : undefined
      if (!entry) continue
      entry.reports = entry.reports.filter(report => !(report.kind === item.kind && report.detail === item.detail))
      if (entry.reports.length > 0) continue
      if (entry.reason === 'partial') this.release(entry, 'resolved')
      else this.release(entry, 'dropped', 'the base found that what holds it up does not concern the game')
    }
  }

  /** Has two annotators write a waiting step again with the base as it is now; the checker reads what they agree on. */
  private async rewrite(entry: WaitingQuestion, grammar: Grammar): Promise<Step | undefined> {
    const number = ++this.pseudo
    const turns = [...entry.turns, ...(entry.real ? [entry.real] : [])].map((turn, index) => ({ ...turn, id: turnId(number, index + 1) }))
    const episode: Episode = { episode: number, source_index: -1, setting: entry.setting, personas: entry.personas, chars: entry.chars, items: entry.items, turns }
    const [a, b] = await Promise.all(['a', 'b'].map(copy => this.desk.annotate(episode, grammar, copy)))
    const index = entry.turns.length - 1
    const step = turns[index]!
    const sideA = a!.check.turns[step.id]
    const sideB = b!.check.turns[step.id]
    const lines = writable(sideA)
    const compared = sideA && sideB ? compareTurn(sideA, sideB) : undefined
    let refused: string[] = []
    if (lines && writable(sideB) && compared?.comparable && compared.same) {
      const context = turns.slice(Math.max(0, index - 3), index).map(turnSource).join('\n')
      const questions = sideA!.effects.map((effect: WrittenEffect, position): Question => ({ id: `s${position + 1}`, turn: step.id, episode: number, line: effect.line, signature: effect.signature, words: effect.words, source: turnSource(step), context, writers: ['a', 'b'] }))
      refused = (await this.desk.check(questions, `check the step of ${entry.id}, written again`)).filter(item => item.verdict === 'no').map(item => item.question.line)
      if (refused.length === 0) {
        const written = (turn: Turn): string[] => {
          for (const side of [a!, b!]) {
            const found = (side.check.turns[turn.id]?.effects ?? []).filter(effect => !effect.near).map(effect => effect.line)
            if (found.length > 0) return found
          }
          return []
        }
        const real = entry.real ? turns[index + 1] : undefined
        return {
          origin: entry.origin, focus: entry.focus, episode, index, player: entry.player, npc: entry.npc, stepLines: lines,
          history: turns.slice(0, index).flatMap((turn, position) => written(turn).map(line => ({ actor: turn.actor, line, turn: position }))),
          real, realLines: real ? written(real) : [], waiting: entry, predictions: entry.predictions,
        }
      }
    }
    entry.reports = stepReports(index, sideA, sideB, refused)
    entry.grammar = grammar.version
    return undefined
  }

  /**
   * Asks waiting questions again after the base changed: `ids` are the questions whose gaps a patch
   * was accepted for. A step is written afresh; expected reactions are written afresh with what the
   * predictors said the first time. Whatever can now be written goes to the engine like a new question.
   */
  async retry(ids: Set<string>, grammar: Grammar): Promise<void> {
    const chosen = this.waiting.filter(entry => ids.has(entry.id)).slice(0, RETRY_LIMIT)
    if (chosen.length === 0) return
    const before = { entered: this.wait.entered, resolved: this.wait.resolved }
    const steps = (await Promise.all(chosen.map(async entry => {
      entry.tries++
      this.wait.retried++
      try {
        if (entry.reason === 'step') {
          const step = await this.rewrite(entry, grammar)
          if (!step) this.record.retries.push({ waiting: entry.id, grammar: grammar.version, result: 'the step still cannot be written', reports: entry.reports })
          return step
        }
        const episode: Episode = { episode: 0, source_index: -1, setting: entry.setting, personas: entry.personas, chars: entry.chars, items: entry.items, turns: entry.turns }
        const step: Step = { origin: entry.origin, focus: entry.focus, episode, index: entry.turns.length - 1, player: entry.player, npc: entry.npc, stepLines: entry.stepLines ?? [], history: entry.history ?? [], real: entry.real, realLines: entry.realLines ?? [], waiting: entry, predictions: entry.predictions }
        return step
      } catch (error) {
        if (this.desk.aborted()) throw error
        this.record.retries.push({ waiting: entry.id, grammar: grammar.version, result: `asking again failed: ${error instanceof Error ? error.message : String(error)}` })
        return undefined
      }
    }))).filter((step): step is Step => step !== undefined)
    const prepared = (await Promise.all(steps.map(step => this.expect(step, grammar)))).filter((entry): entry is Prepared => entry !== undefined)
    await this.enter(prepared, grammar, false)
    this.desk.note(`asked ${chosen.length} waiting questions again with grammar v${grammar.version}: ${this.wait.entered - before.entered} reached the engine, ${this.wait.resolved - before.resolved} are written in full, ${this.waiting.length} still wait`)
  }

  private scene(episode: Pick<Episode, 'setting' | 'chars' | 'personas' | 'items' | 'turns'>, upTo: number): SceneWords {
    return {
      place: `${episode.setting.name}. ${episode.setting.description}`.trim(),
      characters: episode.chars.map(id => ({ id, persona: episode.personas[id] ?? '' })),
      items: episode.items, before: episode.turns.slice(0, upTo).map(turnSource), step: turnSource(episode.turns[upTo]!),
    }
  }

  /** Picks the steps to ask about: turns that both annotators wrote completely and with the same effect. */
  private pick(annotated: AnnotatedEpisode[], verdict: Verdict, grammar: Grammar): Step[] {
    const steps: Step[] = []
    for (const entry of annotated) {
      const { episode } = entry
      const turns = episode.turns
      const refused = (turn: Turn, mark: string): boolean => verdict(episode.episode, turn.id, mark) === 'no'
      const state = (turn: Turn): 'chat' | 'blocked' | string[] => {
        const a = entry.a.check.turns[turn.id]
        const b = entry.b.check.turns[turn.id]
        if (!a || !b) return 'blocked'
        if (a.empty && b.empty) return 'chat'
        const compared = compareTurn(a, b)
        const lines = writable(a)
        if (!compared.comparable || !compared.same || !lines || !writable(b)) return 'blocked'
        return a.effects.some(effect => refused(turn, effect.signature)) ? 'blocked' : lines
      }
      const written = (turn: Turn): string[] => {
        for (const side of [entry.a, entry.b]) {
          const lines = (side.check.turns[turn.id]?.effects ?? []).filter(effect => !effect.near && !refused(turn, effect.signature)).map(effect => effect.line)
          if (lines.length > 0) return lines
        }
        return []
      }
      const imagined = episode.source_index < 0
      if (imagined && !this.focus.has(episode.episode)) continue
      // A LIGHT step is a turn the other character answered; a written scene ends on its step.
      const positions = imagined
        ? [turns.length - 1]
        : turns.map((_, index) => index).filter(index => index + 1 < turns.length && turns[index + 1]!.actor !== turns[index]!.actor).sort((x, y) => Number(x === 0) - Number(y === 0) || x - y)
      const states = new Map(positions.map(index => [index, state(turns[index]!)]))
      const wanted = Math.min(imagined ? 1 : this.desk.options.stepsPerEpisode, positions.filter(index => states.get(index) !== 'chat').length)
      let taken = 0
      for (const index of positions) {
        const lines = states.get(index)!
        if (taken >= wanted || typeof lines === 'string') continue
        const player = turns[index]!.actor
        const npc = imagined ? episode.chars.find(id => id !== player) : turns[index + 1]!.actor
        if (!npc) continue
        taken++
        const real = imagined ? undefined : turns[index + 1]
        steps.push({
          origin: imagined ? 'imagined' : 'light', focus: imagined ? this.focus.get(episode.episode)! : 'a step of a recorded dialogue',
          episode, index, player, npc, stepLines: lines,
          history: turns.slice(0, index).flatMap((turn, position) => written(turn).map(line => ({ actor: turn.actor, line, turn: position }))),
          real, realLines: real ? written(real) : [],
        })
      }
      this.blocked += wanted - taken
      // A step that could not be written is not left behind: it waits, and what stands in its way goes to the base first.
      let short = wanted - taken
      for (const index of positions) {
        if (short <= 0) break
        if (states.get(index) !== 'blocked') continue
        const turn = turns[index]!
        const npc = imagined ? episode.chars.find(id => id !== turn.actor) : turns[index + 1]!.actor
        if (!npc) continue
        short--
        const a = entry.a.check.turns[turn.id]
        const b = entry.b.check.turns[turn.id]
        const reports = stepReports(index, a, b, (a?.effects ?? []).filter(effect => refused(turn, effect.signature)).map(effect => effect.line))
        const held = this.hold({
          origin: imagined ? 'imagined' : 'light', focus: imagined ? this.focus.get(episode.episode)! : 'a step of a recorded dialogue',
          episode, index, player: turn.actor, npc, stepLines: [], history: [], real: imagined ? undefined : turns[index + 1], realLines: [],
        }, 'step', reports, grammar)
        if (this.growing) held.raised = 1
        this.blocking.set(`${episode.episode}:${turn.id}`, held.id)
        // The marks on the turn are already reported by the batch's own check; only a bare difference is reported here.
        for (const report of reports) if (report.kind === 'blocked_step') this.gaps.push({ kind: 'blocked_step', turn: turn.id, episode: episode.episode, detail: report.detail, annotator: 'x', blocks: held.id })
        this.record.questions.push({ turn: turn.id, origin: held.origin, focus: held.focus, waiting: held.id, reports, result: 'the step could not be written; it waits for the base' })
      }
    }
    return steps
  }

  private async predict(scene: SceneWords, npc: string, tag: string): Promise<Prediction[]> {
    const prompt = predictorPrompt(scene, npc)
    return await Promise.all(['a', 'b'].map(async copy => readPrediction((await this.desk.askJson<unknown>('predictor', copy, `say how ${npc} reacts at ${tag}`, prompt)).value, copy)))
  }

  /**
   * Has the predictors' statements written as lines: the scene up to its step, followed by one turn
   * per statement. With `whole` the scene's own turns are written as well (for a scene nobody annotated yet).
   */
  private async write(base: Pick<Episode, 'setting' | 'chars' | 'personas' | 'items' | 'turns' | 'source_index'>, upTo: number, npc: string, predictions: Prediction[], grammar: Grammar, whole: boolean): Promise<{ pseudo: Episode; turns: Record<string, TurnAnnotation>; statements: Statement[]; reports: WaitingReport[]; unwritable: number }> {
    const number = ++this.pseudo
    const scene = base.turns.slice(0, upTo + 1).map((turn, index) => ({ ...turn, id: turnId(number, index + 1) }))
    const spoken = said(predictions)
    const stated: Turn[] = spoken.map((entry, index) => ({ id: turnId(number, scene.length + index + 1), actor: npc, speech: entry.mini.speech, emote: entry.mini.emote || null, action: entry.mini.action || null }))
    const pseudo: Episode = { episode: number, source_index: base.source_index, setting: base.setting, personas: base.personas, chars: base.chars, items: base.items, turns: [...scene, ...stated] }
    const ids = stated.map(turn => turn.id)
    const note = ids.length ? alternativesNote(npc, scene.at(-1)!.id, ids) : undefined
    // The note is shown together with the list of turns to write, so a whole scene is asked for as a list of all its turns.
    const turns = whole || ids.length ? (await this.desk.annotate(pseudo, grammar, 'x', whole ? pseudo.turns.map(turn => turn.id) : ids, note)).check.turns : {}
    const statements = spoken.map((entry, index): Statement => {
      const turn = turns[ids[index]!]
      return { ...entry, turn: ids[index]!, tracked: !turn?.empty, item: { words: miniWords(entry.mini), lines: writable(turn) ?? [], from: [entry.from] } }
    })
    // A statement the base cannot write is a gap of the base. Its place in the scene is kept, so the question can wait for it.
    const reports: WaitingReport[] = []
    let unwritable = 0
    if (!whole) {
      for (const [index, statement] of statements.entries()) {
        if (statement.item.lines.length > 0 || !statement.tracked) continue
        unwritable++
        reports.push(...turnReports(scene.length + index, [turns[statement.turn]]))
      }
    }
    return { pseudo, turns, statements, reports, unwritable }
  }

  private async expect(step: Step, grammar: Grammar): Promise<Prepared | undefined> {
    const tag = step.waiting?.id ?? step.episode.turns[step.index]!.id
    // A question that waited with its predictions is not a new observation of the predictors or of the base.
    const first = !step.waiting || step.waiting.reason === 'step'
    try {
      const scene = this.scene(step.episode, step.index)
      const predictions = step.predictions ?? await this.predict(scene, step.npc, tag)
      const { statements, reports, unwritable } = await this.write(step.episode, step.index, step.npc, predictions, grammar, false)
      if (first) this.unwritable += unwritable
      const merged = merge(statements, grammar)
      let missed = false
      if (step.real && step.realLines.length > 0) {
        // What really came next is a fitting reaction by definition; a predictor that ruled it out was wrong.
        const real: ExpectedItem = { words: miniWords({ speech: step.real.speech, emote: step.real.emote ?? '', action: step.real.action ?? '' }), lines: step.realLines, from: ['light'] }
        for (const not of merged.mustNot.filter(item => itemShows(real, item, grammar))) { missed = true; drop(merged.mustNot, not) }
        if (first) { this.predictorMiss.of++; if (missed) this.predictorMiss.missed++ }
        if (!merged.must.some(item => sameItem(item, real, grammar)) && !merged.allowed.some(item => sameItem(item, real, grammar))) merged.allowed.push(real)
      }
      const conflicts = [...merged.must, ...merged.allowed].map(item => ({ item, against: merged.mustNot.filter(not => itemShows(item, not, grammar)) })).filter(conflict => conflict.against.length > 0 && !conflict.item.from.includes('light'))
      const expectation: Expectation = { must: merged.must, allowed: merged.allowed, mustNot: merged.mustNot, nothing: predictions.length === 2 && predictions.every(prediction => prediction.nothing) }
      return { step, scene, predictions, statements, expectation, conflicts, missed, reports }
    } catch (error) {
      if (this.desk.aborted()) throw error
      this.record.dropped.push(`${tag}: ${error instanceof Error ? error.message : String(error)}`)
      this.desk.note(`the step at ${tag} was dropped — ${error instanceof Error ? error.message : String(error)}`)
      return undefined
    }
  }

  /** Three seats on "is this a fitting thing for the character to do"; the third looks for what speaks against it first. */
  private async fitting(questions: FittingQuestion[]): Promise<Answer[]> {
    const size = Math.max(1, this.desk.options.questionsPerCall)
    const chunks: FittingQuestion[][] = []
    for (let start = 0; start < questions.length; start += size) chunks.push(questions.slice(start, start + size))
    const results = await Promise.all(chunks.map(async chunk => {
      const perSeat = await Promise.all(['seat1', 'seat2', 'seat3'].map(async seat => {
        const { value } = await this.desk.askJson<{ answers?: { id?: string; answer?: string }[] }>('arbiter', seat, `rule on ${chunk.length} reactions two readers disagreed on`, fittingPrompt(chunk, seat === 'seat3'))
        return chunk.map((_, index): Answer => {
          const found = (Array.isArray(value.answers) ? value.answers : []).find(item => item?.id === `Q${index + 1}`)?.answer
          return found === 'yes' || found === 'no' ? found : 'unsure'
        })
      }))
      return chunk.map((_, index): Answer => {
        const yes = perSeat.filter(list => list[index] === 'yes').length
        const no = perSeat.filter(list => list[index] === 'no').length
        return yes >= 2 ? 'yes' : no >= 2 ? 'no' : 'unsure'
      })
    }))
    return results.flat()
  }

  /**
   * The measuring half of the rule work: picks steps, asks two predictors how the other character
   * reacts, has the answers written as lines, and runs the engine with the rules as they are.
   */
  async measure(annotated: AnnotatedEpisode[], verdict: Verdict, grammar: Grammar): Promise<void> {
    const steps = this.pick(annotated, verdict, grammar)
    const prepared = (await Promise.all(steps.map(step => this.expect(step, grammar)))).filter((entry): entry is Prepared => entry !== undefined)
    await this.enter(prepared, grammar, true)
    this.desk.note(`rule questions: ${this.fresh.length} reached the engine (${this.fresh.filter(outcome => outcome === 'fits').length} fit), ${this.blocked} could not be written; ${this.wait.added} were sent back to the base and wait for it`)
  }

  /**
   * Turns prepared steps into questions and runs the engine on them. A question the base cannot
   * write, or cannot write in full, is put on the waiting list; `raise` reports its gaps in this batch.
   */
  private async enter(prepared: Prepared[], grammar: Grammar, raise: boolean): Promise<void> {
    const disputed = prepared.flatMap(entry => entry.conflicts.map(conflict => ({ entry, conflict })))
    const rulings: unknown[] = []
    if (disputed.length > 0) {
      const answers = await this.fitting(disputed.map(({ entry, conflict }) => ({ scene: entry.scene, npc: entry.step.npc, reaction: conflict.item.words })))
      for (const [index, { entry, conflict }] of disputed.entries()) {
        settle(entry.expectation, conflict, answers[index]!)
        rulings.push({ turn: entry.step.waiting?.id ?? entry.step.episode.turns[entry.step.index]!.id, fitting: conflict.item.words, ruledOutAs: conflict.against.map(item => item.words), answer: answers[index] })
      }
    }
    const log = raise ? this.record.questions : this.record.retries
    for (const entry of prepared) {
      const { step, expectation, reports } = entry
      const waited = step.waiting
      const turns = step.episode.turns
      const note = { turn: turns[step.index]!.id, waiting: waited?.id, origin: step.origin, focus: step.focus, player: step.player, npc: step.npc, stepLines: step.stepLines, predictions: entry.predictions, statements: entry.statements.map(statement => ({ from: statement.from, kind: statement.kind, words: statement.item.words, lines: statement.item.lines, tracked: statement.tracked })), expectation, realNextTurnRuledOut: entry.missed }
      if (waited?.reason === 'partial') {
        // The question is stored already; what could not be written the first time is added to it.
        const known = this.cases.find(question => question.id === waited.caseId && !question.stale)
        let revised = false
        if (known && expectationSize(expectation) > expectationSize(known.expectation) && this.run({ ...known, expectation }, grammar, this.rules)?.outcome !== undefined) {
          known.expectation = expectation
          known.revised = [...(known.revised ?? []), { batch: this.desk.batch, grammar: grammar.version }]
          this.desk.repo.saveRuleCase(known)
          revised = true
        }
        if (!known) this.release(waited, 'dropped', 'its stored question can no longer be read')
        else if (reports.length === 0) this.release(waited, 'resolved')
        else this.hold(step, 'partial', reports, grammar, { predictions: entry.predictions, caseId: known.id })
        log.push({ ...note, id: known?.id, result: !known ? 'the stored question is gone' : `${revised ? 'the expected reactions were written again and replace the old ones' : 'nothing more could be written'}; ${reports.length === 0 ? 'nothing is left to wait for' : 'part of it still waits for the base'}` })
        continue
      }
      if (!expectation.nothing && expectation.must.length + expectation.allowed.length === 0) {
        if (!waited) this.blocked++
        if (reports.length === 0) {
          if (waited) this.release(waited, 'dropped', 'no expected reaction is left that could be written')
          log.push({ ...note, result: 'no expected reaction could be written' })
          continue
        }
        const held = this.hold(step, 'expectation', reports, grammar, { predictions: entry.predictions })
        if (raise) this.raise(held)
        log.push({ ...note, waiting: held.id, result: 'no expected reaction could be written; it waits for the base' })
        continue
      }
      const question: RuleCase = {
        id: '', batch: this.desk.batch, origin: step.origin, focus: step.focus,
        setting: step.episode.setting, personas: step.episode.personas, chars: step.episode.chars, items: step.episode.items,
        turns: turns.slice(0, step.index + 1), history: step.history, historyWords: turns.slice(0, step.index).map(turnSource),
        player: step.player, stepLines: step.stepLines, stepWords: turnSource(turns[step.index]!), npc: step.npc, expectation,
        first: { outcome: 'no_rule', rules: this.rules.version, grammar: grammar.version, reaction: [] }, frozen: false,
      }
      const run = this.run(question, grammar, this.rules)
      if (!run || run.outcome === undefined) {
        if (waited) this.release(waited, 'dropped', 'the engine could not read the step')
        else this.blocked++
        log.push({ ...note, result: `the engine could not read the step: ${run?.errors.join('; ') ?? 'error'}` })
        continue
      }
      question.id = `q${this.desk.batch}-${++this.caseSeq}`
      // Every fourth question is held back: the proposer never sees it, so it measures rules it was not written for.
      question.frozen = this.caseSeq % 4 === 0
      question.first = { outcome: run.outcome, rules: this.rules.version, grammar: grammar.version, reaction: run.reaction }
      this.desk.repo.saveRuleCase(question)
      this.cases.push(question)
      this.fresh.push(run.outcome)
      if (waited) this.wait.entered++
      let partly = ''
      if (reports.length > 0) {
        // The question is asked now with what could be written; the rest of the expected reactions waits.
        const held = this.hold(step, 'partial', reports, grammar, { predictions: entry.predictions, caseId: question.id })
        if (raise) this.raise(held)
        partly = held.id
      } else if (waited) this.release(waited, 'resolved')
      log.push({ ...note, id: question.id, frozen: question.frozen, reaction: run.reaction, matched: run.matched, result: run.outcome, ...(partly ? { waiting: partly, stillWaitsFor: reports } : {}) })
    }
    log.push(...rulings.map(ruling => ({ ruling })))
  }

  // ---------- rules ----------

  /** A rule that the base can no longer read is set aside; it never fires until someone rewrites it. */
  revalidate(grammar: Grammar): void {
    let changed = 0
    const rules = this.rules.rules.map(rule => {
      if (rule.stale) return rule
      let errors: string[]
      try { errors = checkRule(rule, grammar) } catch (error) { errors = [error instanceof Error ? error.message : String(error)] }
      if (errors.length === 0) return rule
      changed++
      return { ...rule, stale: errors[0]! }
    })
    if (changed === 0) return
    this.invalidated += changed
    this.rules = { version: this.rules.version + 1, rules }
    this.desk.repo.saveRules(this.rules, `${changed} rules set aside: the base changed under them`)
    this.desk.note(`${changed} rules can no longer be read with grammar v${grammar.version} and were set aside`)
  }

  private stepVerb(question: RuleCase): string {
    try { return parseAction(question.stepLines[0] ?? '').verb } catch { return '?' }
  }

  /** Questions the rules get wrong, in groups of up to three that share the step's verb; this batch's come first. */
  private failing(grammar: Grammar): RuleCase[][] {
    const wrong = this.cases.filter(question => {
      if (question.stale || question.frozen || (question.tried ?? 0) >= 2) return false
      const outcome = this.run(question, grammar, this.rules)?.outcome
      return outcome !== undefined && outcome !== 'fits'
    })
    const byVerb = new Map<string, RuleCase[]>()
    for (const question of wrong) byVerb.set(this.stepVerb(question), [...(byVerb.get(this.stepVerb(question)) ?? []), question])
    const groups: RuleCase[][] = []
    for (const list of byVerb.values()) {
      list.sort((x, y) => y.batch - x.batch)
      for (let start = 0; start < list.length; start += 3) groups.push(list.slice(start, start + 3))
    }
    const newest = (group: RuleCase[]): number => Math.max(...group.map(question => question.batch))
    return groups.sort((x, y) => newest(y) - newest(x) || y.length - x.length)
  }

  /** How many rule patches there is work for. */
  plan(grammar: Grammar): number { return this.failing(grammar).length }

  async grow(grammar: Grammar, slots: number): Promise<void> {
    const groups = this.failing(grammar).slice(0, Math.max(0, slots))
    for (const group of groups) {
      if (this.desk.aborted()) break
      try { await this.propose(group, grammar) } catch (error) {
        if (this.desk.aborted()) throw error
        this.patches.rejected++
        this.desk.note(`a rule patch failed — ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }

  private situation(question: RuleCase, run: CaseRun, grammar: Grammar): RuleSituation {
    const plain = (items: ExpectedItem[]): { words: string; lines: string[] }[] => items.map(item => ({ words: item.words, lines: item.lines }))
    return {
      id: question.id, place: `${question.setting.name}. ${question.setting.description}`.trim(),
      npc: question.npc, persona: question.personas[question.npc] ?? '', player: question.player,
      before: question.historyWords.map((words, index) => ({ words, lines: question.history.filter(entry => entry.turn === index).map(entry => entry.line) })),
      state: worldWords(run.before, question.npc, grammar), stepWords: question.stepWords, stepLines: question.stepLines,
      reaction: run.reaction, matched: run.matched, outcome: run.outcome ?? 'no_rule',
      must: plain(question.expectation.must), allowed: plain(question.expectation.allowed), mustNot: plain(question.expectation.mustNot), nothing: question.expectation.nothing,
    }
  }

  private setTried(question: RuleCase): void {
    question.tried = (question.tried ?? 0) + 1
    this.desk.repo.saveRuleCase(question)
  }

  /** Builds the candidate rule set of a patch and checks it by program: form, the questions it is for, and everything that was right before. */
  private check(patch: RulePatch, id: string, group: RuleCase[], grammar: Grammar): { candidate: RuleSet; added: Rule[]; targets: RuleCase[]; errors: string[] } {
    const batch = this.desk.batch
    const added: Rule[] = (Array.isArray(patch.rules) ? patch.rules : []).map((rule, index) => ({
      id: `r${batch}-${this.ruleSeq + index + 1}`, note: text(rule?.note) || '(no note given)', when: rule?.when,
      if: Array.isArray(rule?.if) ? rule.if : [], then: Array.isArray(rule?.then) ? rule.then : [], created: { batch, patch: id },
    }))
    const replaced = new Set((Array.isArray(patch.replace) ? patch.replace : []).filter(name => this.rules.rules.some(rule => rule.id === name)))
    const candidate: RuleSet = { version: this.rules.version + 1, rules: [...this.rules.rules.filter(rule => !replaced.has(rule.id)), ...added] }
    const named = group.filter(question => (patch.positive ?? []).includes(question.id))
    const targets = named.length > 0 ? named : group
    const errors: string[] = added.length ? [] : ['"rules" is empty']
    for (const rule of added) {
      try { errors.push(...checkRule(rule, grammar).map(error => `rule "${rule.note}": ${error}`)) } catch (error) { errors.push(`rule "${rule.note}" cannot be read: ${error instanceof Error ? error.message : String(error)}`) }
    }
    if (errors.length > 0) return { candidate, added, targets, errors }
    const fresh = new Set(added.map(rule => rule.id))
    for (const question of this.cases) {
      if (question.stale) continue
      const before = this.run(question, grammar, this.rules)
      const after = this.run(question, grammar, candidate)
      if (!after) { errors.push('the engine cannot run the rules as written'); break }
      const clash = after.conflicts.find(conflict => conflict.rules.some(name => fresh.has(name)))
      if (clash && !question.frozen) errors.push(`in situation ${question.id} the rules ${clash.rules.map(name => candidate.rules.find(rule => rule.id === name)?.note ?? name).join(' / ')} are equally narrow and react differently; make one of them narrower`)
      if (targets.includes(question)) {
        if (after.outcome !== 'fits') errors.push(`situation ${question.id} still comes out wrong: ${FINDING[after.outcome ?? 'no_rule']}. With your rules the reaction is: ${after.reaction.join(' ; ') || '(nothing)'}`)
      } else if (before?.outcome === 'fits' && after.outcome !== 'fits') {
        // A held-back question is never shown, so only the fact is passed on.
        errors.push(question.frozen
          ? 'the rules change the reaction in another situation that was right before; make them narrower'
          : `a situation that was right before now comes out wrong (${FINDING[after.outcome ?? 'no_rule']}): after "${question.stepLines.join(' ; ')}" the reaction of ${question.npc} is now ${after.reaction.join(' ; ') || '(nothing)'}`)
      }
    }
    return { candidate, added, targets, errors: [...new Set(errors)] }
  }

  /** One variation of a settled scene, written by the tester, asked of two predictors and run with the candidate rules. */
  private async neighbour(reference: RuleCase, raw: unknown, grammar: Grammar, candidate: RuleSet, patch: string): Promise<{ question: RuleCase; run: CaseRun } | undefined> {
    const fields = (raw ?? {}) as Record<string, unknown>
    const turns = readTurns(fields.turns, 0, name => reference.chars.find(id => id === name || id === `char:${slug(name.replace(/^char:/, ''))}`))
    if (!turns || turns.length === 0 || turns.at(-1)!.actor !== reference.player) return undefined
    const base = { setting: reference.setting, personas: reference.personas, chars: reference.chars, items: itemIds(fields.items, 5), turns, source_index: -1 }
    const last = turns.length - 1
    const predictions = await this.predict(this.scene(base, last), reference.npc, `a variation for ${patch}`)
    const written = await this.write(base, last, reference.npc, predictions, grammar, true)
    const scene = written.pseudo.turns.slice(0, turns.length)
    const stepLines = writable(written.turns[scene[last]!.id])
    if (!stepLines) return undefined
    const merged = merge(written.statements, grammar)
    // Without the seats, what the two predictors disagree on is left out on both sides.
    const expectation: Expectation = { must: merged.must, allowed: merged.allowed, mustNot: merged.mustNot, nothing: predictions.every(prediction => prediction.nothing) }
    for (const conflict of merged.conflicts) settle(expectation, conflict, 'unsure')
    if (!expectation.nothing && expectation.must.length + expectation.allowed.length === 0) return undefined
    const question: RuleCase = {
      id: `n${this.desk.batch}-${++this.neighbourSeq}`, batch: this.desk.batch, origin: 'neighbour', focus: `${text(fields.kind) || 'variation'}: ${text(fields.what_changed)}`,
      setting: base.setting, personas: base.personas, chars: base.chars, items: base.items, turns: scene,
      history: scene.slice(0, last).flatMap((turn, position) => (written.turns[turn.id]?.effects ?? []).filter(effect => !effect.near).map(effect => ({ actor: turn.actor, line: effect.line, turn: position }))),
      historyWords: scene.slice(0, last).map(turnSource), player: reference.player, stepLines, stepWords: turnSource(scene[last]!), npc: reference.npc, expectation,
      first: { outcome: 'no_rule', rules: candidate.version, grammar: grammar.version, reaction: [] }, frozen: false, patch,
    }
    const run = this.run(question, grammar, candidate)
    return run && run.outcome !== undefined ? { question, run } : undefined
  }

  /** The same action in the same tracked state, yet the readers expect opposite things: the base tracks too little. */
  private sameEffect(a: RuleCase, runA: CaseRun, b: RuleCase, runB: CaseRun, grammar: Grammar): boolean {
    const mark = (question: RuleCase): string => canonical(question.stepLines.map(line => { try { return signature(computeEffect(parseAction(line), grammar)) } catch { return line } }).sort())
    if (mark(a) !== mark(b) || runA.situation !== runB.situation) return false
    const clash = (x: Expectation, y: Expectation): boolean => [...x.must, ...x.allowed].some(item => y.mustNot.some(not => itemShows(item, not, grammar))) || (x.nothing && y.must.length > 0)
    return clash(a.expectation, b.expectation) || clash(b.expectation, a.expectation)
  }

  private async propose(group: RuleCase[], grammar: Grammar): Promise<void> {
    const id = `RP${this.desk.batch}-${++this.patchSeq}`
    const verb = this.stepVerb(group[0]!)
    const record: Record<string, unknown> = { id, verb, questions: group.map(question => question.id), rules: this.rules.version, grammar: grammar.version }
    const finish = (result: string, detail: string): void => {
      this.desk.repo.writeJson(`${this.dir}/rule_patches/${id}.json`, { ...record, result, detail })
      this.desk.note(`${id} on "${verb}" (${group.map(question => question.id).join(', ')}): ${result}${detail ? ` — ${detail}` : ''}`)
    }
    const situations = group.map(question => this.situation(question, this.run(question, grammar, this.rules)!, grammar))
    const prompt = ruleProposerPrompt(grammar, this.rules.rules.filter(rule => !rule.stale && rule.when?.verb === verb), situations)
    this.patches.proposed++
    let patch = (await this.desk.askJson<RulePatch>('proposer', 'r1', `write rules for ${group.length} situations on "${verb}"`, prompt)).value
    record.patch = patch
    if (patch.decision === 'needs_base') {
      this.patches.needsBase++
      this.needs.push({ detail: `Rules for the reaction to this turn cannot be written: ${text(patch.needs) || text(patch.reason)} (layer: ${patch.layer ?? 'grammar'})`, caseId: group[0]!.id })
      for (const question of group) this.setTried(question)
      return finish('needs the base', text(patch.needs) || text(patch.reason))
    }
    if (patch.decision !== 'rule') {
      this.patches.rejected++
      for (const question of group) this.setTried(question)
      return finish('skipped', text(patch.reason))
    }
    let checked = this.check(patch, id, group, grammar)
    if (checked.errors.length > 0) {
      record.firstErrors = checked.errors
      patch = (await this.desk.askJson<RulePatch>('proposer', 'r1', `repair the rules of ${id}`, proposerRepairPrompt(prompt, JSON.stringify(patch, null, 1), checked.errors.slice(0, 12)))).value
      record.patch = patch
      if (patch.decision === 'rule') checked = this.check(patch, id, group, grammar)
      if (patch.decision !== 'rule' || checked.errors.length > 0) {
        this.patches.rejected++
        record.errors = checked.errors
        for (const question of group) this.setTried(question)
        return finish('rejected', patch.decision !== 'rule' ? 'the repaired answer holds no rules' : `failed the program checks: ${checked.errors[0]}`)
      }
    }
    const { candidate, added, targets } = checked
    record.added = added

    // Neighbouring questions: one variation that should change nothing, one that should change the reaction.
    const reference = targets[0]!
    const referenceRun = this.run(reference, grammar, candidate)!
    const failures: string[] = []
    const made: { question: RuleCase; run: CaseRun }[] = []
    try {
      const reaction = reactionWords(referenceRun.reaction, grammar) || referenceRun.reaction.join(' ; ')
      const { value } = await this.desk.askJson<{ variations?: unknown[] }>('tester', 't', `write variations of ${reference.id} for ${id}`, testerPrompt(this.scene(reference, reference.turns.length - 1), reference.player, reference.npc, reaction))
      const found = await Promise.all((Array.isArray(value.variations) ? value.variations : []).slice(0, 2).map(raw => this.neighbour(reference, raw, grammar, candidate, id)))
      made.push(...found.filter((entry): entry is { question: RuleCase; run: CaseRun } => entry !== undefined))
    } catch (error) {
      if (this.desk.aborted()) throw error
      record.neighbourError = error instanceof Error ? error.message : String(error)
    }
    const neighbours: unknown[] = []
    for (const { question, run } of made) {
      this.neighbours.asked++
      if (run.outcome === 'fits') this.neighbours.fit++
      const untracked = this.sameEffect(reference, referenceRun, question, run, grammar)
      if (untracked) {
        this.sameEffectGaps++
        this.needs.push({ detail: `The same action in the same tracked state calls for a different reaction here than in a scene much like it, so what differs between the two is not tracked. The difference: ${question.focus}`, caseId: question.id })
      } else if (run.outcome === 'has_must_not') failures.push(`in a neighbouring scene (${question.focus}) the reaction ${run.reaction.join(' ; ')} is one that must not come`)
      neighbours.push({ id: question.id, focus: question.focus, stepLines: question.stepLines, expectation: question.expectation, reaction: run.reaction, outcome: run.outcome, sameStateDifferentExpectation: untracked })
    }
    record.neighbours = neighbours
    const accepted = failures.length === 0
    if (accepted) {
      this.rules = candidate
      this.ruleSeq += added.length
      this.desk.repo.saveRules(candidate, `${id}: ${added.map(rule => rule.note).join('; ')}`)
      this.patches.accepted++
    } else {
      this.patches.rejected++
      for (const question of group) this.setTried(question)
    }
    // A neighbour is a question like any other from now on, measured with the rules that are in force.
    for (const { question } of made) {
      const now = this.run(question, grammar, this.rules)
      if (!now || now.outcome === undefined) continue
      question.first = { outcome: now.outcome, rules: this.rules.version, grammar: grammar.version, reaction: now.reaction }
      this.desk.repo.saveRuleCase(question)
      this.cases.push(question)
    }
    finish(accepted ? 'accepted' : 'rejected', accepted ? `${added.length} rules (rule set v${candidate.version}); ${made.filter(entry => entry.run.outcome === 'fits').length} of ${made.length} neighbouring scenes fit` : failures[0]!)
  }

  // ---------- upkeep and numbers ----------

  /** Drops rules nothing needs: set-aside ones, exact repeats, and old ones that answer in no stored question. */
  tidy(grammar: Grammar, olderThan: number): string[] {
    const used = new Set<string>()
    for (const question of this.cases) if (!question.stale) for (const name of this.run(question, grammar, this.rules)?.matched ?? []) used.add(name)
    const seen = new Set<string>()
    const dropped: string[] = []
    const kept = this.rules.rules.filter(rule => {
      const form = canonical({ when: rule.when, if: rule.if, then: rule.then })
      const reason = rule.stale ? 'set aside earlier' : seen.has(form) ? 'a repeat of another rule' : !used.has(rule.id) && rule.created.batch <= this.desk.batch - olderThan ? 'answers in no stored question' : undefined
      seen.add(form)
      if (reason) dropped.push(`${rule.id} (${reason})`)
      return !reason
    })
    if (dropped.length > 0) {
      this.rules = { version: this.rules.version + 1, rules: kept }
      this.desk.repo.saveRules(this.rules, `tidied: dropped ${dropped.join(', ')}`)
      this.desk.note(`rules tidied: dropped ${dropped.join(', ')}`)
    }
    return dropped
  }

  /** The numbers of this batch's rule work, measured with the base and the rules as they stand at its end. */
  finish(grammar: Grammar, calls: { base: number; rule: number }): RuleMetrics {
    const stored = { fits: 0, total: 0 }
    const frozen = { fits: 0, total: 0 }
    let repetition = 0
    let conflicts = 0
    for (const question of this.cases) {
      if (question.stale) continue
      const run = this.run(question, grammar, this.rules)
      if (!run || run.outcome === undefined) {
        question.stale = true
        this.desk.repo.saveRuleCase(question)
        continue
      }
      for (const tally of question.frozen ? [stored, frozen] : [stored]) { tally.total++; if (run.outcome === 'fits') tally.fits++ }
      if (run.repetition) repetition++
      if (run.conflicts.length > 0) conflicts++
    }
    const outcomes: Record<Outcome, number> = { fits: 0, no_rule: 0, missing_must: 0, has_must_not: 0, outside: 0 }
    this.waitingList()
    for (const outcome of this.fresh) outcomes[outcome]++
    const metrics: RuleMetrics = {
      rulesBefore: this.rulesBefore, rulesAfter: this.rules.version, rules: this.rules.rules.filter(rule => !rule.stale).length,
      questions: this.fresh.length, firstPass: ratio(outcomes.fits, this.fresh.length), outcomes,
      blocked: this.blocked, unwritable: this.unwritable,
      waiting: { ...this.wait, after: this.waiting.length },
      storedPass: ratio(stored.fits, stored.total), frozenPass: ratio(frozen.fits, frozen.total),
      predictorMiss: this.predictorMiss, patches: this.patches, neighbours: this.neighbours,
      repetition, conflicts, invalidated: this.invalidated, sameEffectGaps: this.sameEffectGaps,
      callShare: { base: ratio(calls.base, calls.base + calls.rule) ?? 0, rule: ratio(calls.rule, calls.base + calls.rule) ?? 0 },
    }
    this.desk.repo.writeJson(`${this.dir}/rule_questions.json`, { ...this.record, waiting: this.waiting.map(entry => ({ id: entry.id, since: entry.batch, reason: entry.reason, focus: entry.focus, question: entry.caseId, step: turnSource(entry.turns.at(-1)!), reports: entry.reports, raised: entry.raised, tries: entry.tries })), needs: this.needs, metrics })
    return metrics
  }
}
