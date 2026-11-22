// The engine: a program without model calls. It reads the base (list, grammar, effect table) and
// the rules, applies what an action does to the world and to the memory of whoever was there, and
// finds each character's reaction by matching rules. It knows nothing of how the base or the
// rules came about.

import { canonical, computeEffect, resolveValue, sayAction, signature } from './effects.ts'
import { checkAction } from './grammar.ts'
import { actionText, parseAction, valueText } from './parse.ts'
import type { Action, ActionPattern, Change, Condition, Effect, Expectation, ExpectedItem, Grammar, MemoryRecord, Outcome, Reaction, RolePattern, Rule, RuleCase, RuleSet, StepResult, Value, World } from './types.ts'

// ---------- the world ----------

export interface SceneFrame { setting: { id: string }; chars: string[]; items: string[] }

/** A world at the start of a scene: everyone and everything listed is at the scene's place. */
export function newWorld(scene: SceneFrame): World {
  const world: World = { step: 0, place: scene.setting.id, present: [...scene.chars], facts: {}, numbers: {}, memory: {}, log: [], provenance: [] }
  for (const id of [...scene.chars, ...scene.items]) applyChange(world, { op: 'set', target: 'location', of: id, value: scene.setting.id }, undefined)
  for (const id of scene.chars) world.memory[id] = []
  return world
}

function numberKey(of: string, toward?: string): string {
  return toward === undefined ? of : `${of}|${toward}`
}

function applyChange(world: World, change: Change, grammar: Grammar | undefined): void {
  const number = grammar?.state.numbers.find(item => item.name === change.target)
  if (change.op === 'shift' || change.op === 'level') {
    if (!number) return
    const table = (world.numbers[change.target] ??= {})
    const key = numberKey(change.of, change.toward)
    const now = table[key] ?? 0
    const next = change.op === 'shift' ? now + (change.value === 'up' ? 1 : -1) : number.levels.indexOf(change.value)
    if (next < 0 && change.op === 'level') return
    table[key] = Math.min(number.levels.length - 1, Math.max(0, next))
  } else {
    const table = (world.facts[change.target] ??= {})
    const values = table[change.of] ?? []
    if (change.op === 'set') table[change.of] = [change.value]
    else if (change.op === 'add') table[change.of] = values.includes(change.value) ? values : [...values, change.value]
    else table[change.of] = values.filter(value => value !== change.value)
  }
  world.provenance.push({ step: world.step, target: change.target, of: change.of, ...(change.toward === undefined ? {} : { toward: change.toward }), op: change.op, value: change.value })
}

export interface Applied { action: Action; effect: Effect; key: string | null; perceivers: string[] }

/**
 * Step 1 of the engine: what the action does. Facts and numbers change, and whoever the effect
 * table names keeps a record. Returns who perceived it, the doer left out.
 */
export function applyAction(world: World, action: Action, grammar: Grammar, by: 'script' | 'player' | 'rule', rule?: string): Applied {
  const effect = computeEffect(action, grammar)
  world.step++
  world.log.push({ step: world.step, line: actionText(action), by, ...(rule ? { rule } : {}) })
  for (const change of effect.changes) applyChange(world, change, grammar)
  const named = effect.memory.filter(id => id !== '$witnesses' && /^(char|group):/.test(id))
  const everyone = effect.memory.includes('$witnesses') ? world.present : []
  const keepers = [...new Set([...named, ...everyone])]
  let key: string | null = null
  if (effect.event) {
    key = canonical(effect.event)
    const happened = ((world.facts.happened ??= {}).world ??= [])
    happened.push(key)
    for (const id of keepers) {
      const record: MemoryRecord = { step: world.step, how: id === action.subject ? 'did' : 'witnessed', event: effect.event, key }
      ;(world.memory[id] ??= []).push(record)
    }
  }
  // A statement of how things are leaves no record, but those present still hear it.
  const perceivers = (keepers.length ? keepers : world.present).filter(id => id !== action.subject && world.present.includes(id))
  return { action, effect, key, perceivers }
}

/** Replays the recorded changes on an empty world and tells whether they give the same facts and numbers. */
export function checkProvenance(world: World, grammar: Grammar): boolean {
  const replay: World = { step: 0, place: world.place, present: world.present, facts: {}, numbers: {}, memory: {}, log: [], provenance: [] }
  for (const entry of world.provenance) applyChange(replay, entry, grammar)
  const facts = { ...world.facts }
  delete facts.happened
  return canonical(replay.facts) === canonical(facts) && canonical(replay.numbers) === canonical(world.numbers)
}

// ---------- rules ----------

interface Bound { text: string; effect: string }
type Bindings = Record<string, Bound>
interface MatchContext { self: string; actor: string; grammar: Grammar }

function bound(value: Value, grammar: Grammar): Bound {
  return { text: valueText(value), effect: resolveValue(value, grammar) }
}

function entityBound(id: string): Bound { return { text: id, effect: id } }

function matchText(pattern: string, found: Bound, context: MatchContext, bindings: Bindings): boolean {
  if (pattern === '*') return true
  if (pattern === '$self') return found.text === context.self
  if (pattern === '$actor') return found.text === context.actor
  if (pattern.startsWith('$')) {
    const name = pattern.slice(1)
    const earlier = bindings[name]
    if (earlier) return earlier.text === found.text
    bindings[name] = found
    return true
  }
  return pattern === found.text
}

function matchValue(pattern: RolePattern, value: Value | undefined, context: MatchContext, bindings: Bindings): boolean {
  if (pattern === '-') return value === undefined
  if (value === undefined) return false
  if (typeof pattern === 'string') return matchText(pattern, bound(value, context.grammar), context, bindings)
  return value.kind === 'action' && matchAction(pattern, value.action, context, bindings)
}

function matchAction(pattern: ActionPattern, action: Action, context: MatchContext, bindings: Bindings): boolean {
  if (pattern.verb !== '*' && pattern.verb !== action.verb) return false
  if (pattern.subject !== undefined && !matchText(pattern.subject, entityBound(action.subject), context, bindings)) return false
  for (const [name, wanted] of Object.entries(pattern.roles ?? {})) {
    if (!matchValue(wanted, action.roles.find(role => role.name === name)?.value, context, bindings)) return false
  }
  return true
}

function resolve(template: string, bindings: Bindings): string | undefined {
  if (!template.startsWith('$')) return template
  return bindings[template.slice(1)]?.effect
}

function holds(condition: Condition, world: World, self: string, key: string | null, bindings: Bindings, grammar: Grammar): boolean {
  if (condition.kind === 'fact') {
    const of = resolve(condition.of, bindings)
    if (of === undefined) return false
    const values = world.facts[condition.fact]?.[of] ?? []
    const wanted = condition.value === undefined ? undefined : resolve(condition.value, bindings)
    if (condition.value !== undefined && wanted === undefined) return false
    const found = wanted === undefined ? values.length > 0 : values.includes(wanted)
    return found === (condition.holds !== false)
  }
  if (condition.kind === 'number') {
    const number = grammar.state.numbers.find(item => item.name === condition.number)
    const of = resolve(condition.of, bindings)
    const toward = condition.toward === undefined ? undefined : resolve(condition.toward, bindings)
    if (!number || of === undefined || (condition.toward !== undefined && toward === undefined)) return false
    const level = world.numbers[condition.number]?.[numberKey(of, toward)] ?? 0
    const min = condition.min === undefined ? 0 : number.levels.indexOf(condition.min)
    const max = condition.max === undefined ? number.levels.length - 1 : number.levels.indexOf(condition.max)
    return min >= 0 && max >= 0 && level >= min && level <= max
  }
  const records = world.memory[self] ?? []
  let count: number
  if (condition.same) count = key === null ? 0 : records.filter(record => record.key === key).length
  else {
    const args = (condition.args ?? []).map(template => template === '_' ? '_' : resolve(template, bindings))
    if (args.includes(undefined)) return false
    count = records.filter(record => record.event.name === condition.event && args.every((arg, index) => arg === '_' || record.event.args[index] === arg)).length
  }
  return count >= (condition.min ?? 1) && count <= (condition.max ?? Number.POSITIVE_INFINITY)
}

function patternWeight(pattern: ActionPattern): number {
  let weight = pattern.subject !== undefined && pattern.subject !== '*' && pattern.subject !== '$actor' ? 1 : 0
  for (const wanted of Object.values(pattern.roles ?? {})) {
    if (typeof wanted === 'string') weight += wanted === '*' || (wanted.startsWith('$') && wanted !== '$self' && wanted !== '$actor') ? 0 : 1
    else weight += 1 + patternWeight(wanted)
  }
  return weight
}

/** How narrow a rule is: every fixed part of its pattern and every condition counts one. */
export function specificity(rule: Rule): number {
  return patternWeight(rule.when) + rule.if.length
}

function fill(template: string, bindings: Bindings): string {
  return template.replace(/\$([a-z_][a-z0-9_]*)/g, (whole, name: string) => bindings[name]?.text ?? whole)
}

interface Match { rule: Rule; actions: Action[]; weight: number; signature: string; order: number }

function matchRule(rule: Rule, order: number, trigger: Applied, world: World, self: string, grammar: Grammar): Match | undefined {
  if (rule.stale) return undefined
  const context: MatchContext = { self, actor: trigger.action.subject, grammar }
  const bindings: Bindings = {}
  if (!matchAction({ ...rule.when, subject: rule.when.subject ?? '$actor' }, trigger.action, context, bindings)) return undefined
  for (const role of trigger.action.roles) bindings[role.name] ??= bound(role.value, grammar)
  bindings.self = entityBound(self)
  bindings.actor = entityBound(trigger.action.subject)
  for (const condition of rule.if) if (!holds(condition, world, self, trigger.key, bindings, grammar)) return undefined
  const actions: Action[] = []
  for (const template of rule.then) {
    try {
      const action = parseAction(fill(template, bindings))
      if (action.subject !== self || checkAction(action, grammar, { listed: [] }).length > 0) return undefined
      computeEffect(action, grammar)
      actions.push(action)
    } catch { return undefined }
  }
  return { rule, actions, weight: specificity(rule), signature: canonical(actions.map(action => signature(computeEffect(action, grammar)))), order }
}

/**
 * Which rule answers when several match. The narrowest rule wins; among equally narrow ones the
 * one that entered the rule set first. Nothing here is random, so a replay gives the same reaction.
 */
export function chooseRule<T extends { weight: number; order: number }>(matches: T[]): T | undefined {
  return [...matches].sort((a, b) => b.weight - a.weight || a.order - b.order)[0]
}

export interface StepOptions {
  /** The character whose actions come from outside; rules never answer for it. */
  player: string
  by?: 'player' | 'script'
}

/**
 * One step of the engine: the given actions take effect, then every character who perceived one of
 * them reacts by its best matching rule, and each reaction takes effect and is perceived in turn.
 * A character reacts at most once per step.
 */
export function runStep(world: World, actions: Action[], grammar: Grammar, rules: RuleSet, options: StepOptions): StepResult {
  const result: StepResult = { reactions: [], conflicts: [], matched: {} }
  let triggers = actions.map(action => applyAction(world, action, grammar, options.by ?? 'player'))
  const reacted = new Set<string>([options.player])
  while (triggers.length > 0) {
    const next: Applied[] = []
    const characters = [...new Set(triggers.flatMap(trigger => trigger.perceivers))].filter(id => !reacted.has(id))
    for (const character of characters) {
      const matches = triggers.filter(trigger => trigger.perceivers.includes(character))
        .flatMap(trigger => rules.rules.map((rule, order) => matchRule(rule, order, trigger, world, character, grammar)))
        .filter((match): match is Match => match !== undefined)
      result.matched[character] = [...new Set(matches.map(match => match.rule.id))]
      const chosen = chooseRule(matches)
      if (!chosen) continue
      const rivals = matches.filter(match => match.weight === chosen.weight && match.signature !== chosen.signature)
      if (rivals.length > 0) result.conflicts.push({ character, rules: [...new Set([chosen.rule.id, ...rivals.map(match => match.rule.id)])] })
      reacted.add(character)
      result.reactions.push({ rule: chosen.rule.id, character, lines: chosen.actions.map(actionText), actions: chosen.actions })
      for (const action of chosen.actions) next.push(applyAction(world, action, grammar, 'rule', chosen.rule.id))
    }
    triggers = next
  }
  return result
}

/** Checks a rule against the base without running it. An empty result means it can be stored. */
export function checkRule(rule: Pick<Rule, 'when' | 'if' | 'then'>, grammar: Grammar): string[] {
  const errors: string[] = []
  const names = new Set(['self', 'actor'])
  const walk = (pattern: ActionPattern, outer: boolean): void => {
    if (!pattern || typeof pattern.verb !== 'string') { errors.push('a pattern needs "verb"'); return }
    const verb = grammar.verbs.find(item => item.name === pattern.verb)
    if (!verb) { errors.push(`"${pattern.verb}" is not a verb of the grammar`); return }
    if (pattern.subject?.startsWith('$')) names.add(pattern.subject.slice(1))
    for (const [name, wanted] of Object.entries(pattern.roles ?? {})) {
      if (!verb.roles.some(role => role.name === name)) { errors.push(`"${name}" is not a role of the verb "${pattern.verb}"`); continue }
      if (typeof wanted === 'string') { if (wanted.startsWith('$')) names.add(wanted.slice(1)) }
      else if (wanted && typeof wanted === 'object') walk(wanted, false)
      else errors.push(`the pattern for role "${name}" must be a text or an action pattern`)
    }
    if (outer) for (const role of verb.roles) names.add(role.name)
  }
  walk(rule.when, true)
  const known = (template: unknown, place: string): void => {
    if (typeof template !== 'string' || !template) { errors.push(`${place} must be a non-empty text`); return }
    if (template.startsWith('$') && !names.has(template.slice(1))) errors.push(`${place} names "${template}", which the pattern does not bind`)
  }
  for (const condition of Array.isArray(rule.if) ? rule.if : []) {
    if (condition.kind === 'fact') {
      if (!grammar.state.facts.some(fact => fact.name === condition.fact)) errors.push(`"${String(condition.fact)}" is not a fact on the list`)
      known(condition.of, 'a fact condition\'s "of"')
      if (condition.value !== undefined) known(condition.value, 'a fact condition\'s "value"')
    } else if (condition.kind === 'number') {
      const number = grammar.state.numbers.find(item => item.name === condition.number)
      if (!number) { errors.push(`"${String(condition.number)}" is not a number on the list`); continue }
      known(condition.of, 'a number condition\'s "of"')
      if (condition.toward !== undefined) known(condition.toward, 'a number condition\'s "toward"')
      for (const level of [condition.min, condition.max]) if (level !== undefined && !number.levels.includes(level)) errors.push(`"${level}" is not a level of "${number.name}"`)
    } else if (condition.kind === 'memory') {
      if (!condition.same) {
        if (!Object.values(grammar.effects).some(effect => effect.event?.name === condition.event)) errors.push(`no verb records an event named "${String(condition.event)}"`)
        for (const arg of condition.args ?? []) if (arg !== '_') known(arg, 'a memory condition\'s argument')
      }
    } else errors.push(`unknown condition kind "${String((condition as { kind?: unknown }).kind)}"`)
  }
  if (!Array.isArray(rule.then) || rule.then.length === 0) errors.push('"then" must hold at least one reaction line')
  for (const line of Array.isArray(rule.then) ? rule.then : []) {
    if (typeof line !== 'string' || !/^\s*\$self\s*:/.test(line)) { errors.push(`reaction "${String(line)}" must start with "$self:"`); continue }
    for (const found of line.matchAll(/\$([a-z_][a-z0-9_]*)/g)) if (!names.has(found[1]!)) errors.push(`reaction "${line}" names "$${found[1]}", which the pattern does not bind`)
    for (const found of line.matchAll(/([a-z_][a-z0-9_]*)\(/g)) if (!grammar.verbs.some(verb => verb.name === found[1])) errors.push(`reaction "${line}" uses "${found[1]}", which is not a verb of the grammar`)
  }
  return [...new Set(errors)]
}

// ---------- comparing a reaction with what was expected ----------

function coversValue(found: Value | undefined, wanted: Value): boolean {
  if (!found) return false
  if (wanted.kind === 'action') return found.kind === 'action' && covers(found.action, wanted.action)
  return valueText(found) === valueText(wanted)
}

/** True when `found` does everything `wanted` says: same doer and verb, and every role of `wanted` with the same value. */
export function covers(found: Action, wanted: Action): boolean {
  return found.subject === wanted.subject && found.verb === wanted.verb
    && wanted.roles.every(role => coversValue(found.roles.find(other => other.name === role.name)?.value, role.value))
}

function readLines(lines: string[]): Action[] {
  return lines.flatMap(line => { try { return [parseAction(line)] } catch { return [] } })
}

/** An expected item is shown when each of its lines is done by some action of the reaction, by effect or by form. */
function shown(item: ExpectedItem, reaction: Action[], grammar: Grammar): boolean {
  const wanted = readLines(item.lines)
  if (wanted.length === 0 || wanted.length !== item.lines.length) return false
  const sign = (action: Action): string | undefined => { try { return signature(computeEffect(action, grammar)) } catch { return undefined } }
  const done = reaction.map(sign)
  return wanted.every(line => { const mark = sign(line); return reaction.some((action, index) => (mark !== undefined && done[index] === mark) || covers(action, line)) })
}

/**
 * Where a reaction falls against the expected range. The range is: everything under "must" is
 * shown, nothing under "must not" is shown, and when nothing is required the reaction is one of
 * the allowed ones.
 */
export function compareReaction(reaction: Action[], expectation: Expectation, grammar: Grammar): Outcome {
  if (reaction.length === 0) return expectation.nothing ? 'fits' : 'no_rule'
  if (expectation.mustNot.some(item => shown(item, reaction, grammar))) return 'has_must_not'
  if (expectation.must.some(item => !shown(item, reaction, grammar))) return 'missing_must'
  if (expectation.must.length > 0) return 'fits'
  return expectation.allowed.some(item => shown(item, reaction, grammar)) ? 'fits' : 'outside'
}

/** True when the two items say the same thing: each shows the other. */
export function sameItem(a: ExpectedItem, b: ExpectedItem, grammar: Grammar): boolean {
  return a.lines.length > 0 && b.lines.length > 0 && shown(a, readLines(b.lines), grammar) && shown(b, readLines(a.lines), grammar)
}

/** True when doing `item` would show `other` (used to find a "must" of one predictor inside a "must not" of the other). */
export function itemShows(item: ExpectedItem, other: ExpectedItem, grammar: Grammar): boolean {
  return item.lines.length > 0 && shown(other, readLines(item.lines), grammar)
}

// ---------- running a stored question ----------

export interface CaseRun {
  /** Undefined when the question can no longer be read with this base. */
  outcome: Outcome | undefined
  errors: string[]
  reactions: Reaction[]
  reaction: string[]
  conflicts: StepResult['conflicts']
  matched: string[]
  /** The same thing was done to the character before, and it reacts exactly as it did then. */
  repetition: boolean
  provenanceOk: boolean
  /** Canonical text of everything a rule could look at before the step: used to tell equal situations. */
  situation: string
  before: World
  after: World
}

export function runCase(question: RuleCase, grammar: Grammar, rules: RuleSet): CaseRun {
  const world = newWorld(question)
  const errors: string[] = []
  const read = (line: string, actor: string): Action | undefined => {
    try {
      const action = parseAction(line)
      const problems = checkAction(action, grammar, { listed: [] })
      if (action.subject !== actor) problems.push(`the subject is not ${actor}`)
      if (problems.length) { errors.push(`${line}: ${problems.join('; ')}`); return undefined }
      computeEffect(action, grammar)
      return action
    } catch (error) { errors.push(`${line}: ${error instanceof Error ? error.message : String(error)}`); return undefined }
  }
  for (const entry of question.history) {
    const action = read(entry.line, entry.actor)
    if (action) applyAction(world, action, grammar, 'script')
  }
  const step = question.stepLines.map(line => read(line, question.player)).filter((action): action is Action => action !== undefined)
  const before = structuredClone(world)
  const situation = canonical({ facts: world.facts, numbers: world.numbers, memory: (world.memory[question.npc] ?? []).map(record => record.key) })
  if (errors.length > 0 || step.length === 0) {
    return { outcome: undefined, errors: errors.length ? errors : ['the step has no line'], reactions: [], reaction: [], conflicts: [], matched: [], repetition: false, provenanceOk: true, situation, before, after: world }
  }
  const result = runStep(world, step, grammar, rules, { player: question.player })
  const own = result.reactions.filter(reaction => reaction.character === question.npc)
  const actions = own.flatMap(reaction => reaction.actions)
  const reaction = actions.map(actionText)
  // Was the same step taken earlier in the history, and did the character answer then as it does now?
  let repetition = false
  const stepText = canonical(step.map(actionText))
  for (let index = 0; index < question.history.length && !repetition && reaction.length > 0; index++) {
    if (question.history[index]!.actor !== question.player) continue
    let end = index
    while (end < question.history.length && question.history[end]!.actor === question.player) end++
    const earlier = question.history.slice(index, end).map(entry => { try { return actionText(parseAction(entry.line)) } catch { return entry.line } })
    if (canonical(earlier) !== stepText) continue
    let stop = end
    while (stop < question.history.length && question.history[stop]!.actor === question.npc) stop++
    const answered = question.history.slice(end, stop).map(entry => { try { return actionText(parseAction(entry.line)) } catch { return entry.line } })
    repetition = canonical(answered) === canonical(reaction)
  }
  return {
    outcome: compareReaction(actions, question.expectation, grammar), errors, reactions: result.reactions, reaction,
    conflicts: result.conflicts, matched: result.matched[question.npc] ?? [], repetition,
    provenanceOk: checkProvenance(world, grammar), situation, before, after: world,
  }
}

// ---------- the world in words ----------

/** What a rule could look at, for the agent that writes rules: tracked values and the character's records. */
export function worldWords(world: World, character: string, grammar: Grammar): string {
  const facts = Object.entries(world.facts).filter(([name]) => name !== 'happened')
    .flatMap(([name, table]) => Object.entries(table).filter(([, values]) => values.length > 0).map(([of, values]) => `- ${name}(${of}) = ${values.join(' ; ')}`))
  const numbers = Object.entries(world.numbers).flatMap(([name, table]) => {
    const levels = grammar.state.numbers.find(item => item.name === name)?.levels ?? []
    return Object.entries(table).map(([key, level]) => `- ${name}(${key.replace('|', ' toward ')}) = ${levels[level] ?? level}`)
  })
  const records = (world.memory[character] ?? []).map(record => `- step ${record.step}, ${record.how}: ${record.event.name}(${record.event.args.join(', ')})`)
  return [`Facts:\n${facts.join('\n') || '- (none)'}`, `Numbers:\n${numbers.join('\n') || '- (all at their lowest level)'}`, `Records in the memory of ${character}:\n${records.join('\n') || '- (none)'}`].join('\n\n')
}

/** A reaction as a player would read it, built from each verb's sentence pattern. */
export function reactionWords(lines: string[], grammar: Grammar): string {
  return readLines(lines).map(action => sayAction(action, grammar)).join('. ')
}
