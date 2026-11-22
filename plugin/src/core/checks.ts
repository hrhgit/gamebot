import { computeEffect, effectWords, signature } from './effects.ts'
import { checkAction, verbsUsed } from './grammar.ts'
import { actionText, parseAnnotation } from './parse.ts'
import type { Episode, Grammar, Line, Turn } from './types.ts'

/** Version of the program checks in this file; recorded with every ruling. */
export const CHECKS_VERSION = 1

export interface WrittenEffect {
  line: string
  near: boolean
  signature: string
  words: string
  verbs: string[]
}

export interface TurnAnnotation {
  turn: string
  lines: Line[]
  effects: WrittenEffect[]
  unmapped: { label: string; quote: string }[]
  /** Structure errors per raw line; such lines carry no effect. */
  invalid: { raw: string; errors: string[] }[]
  empty: boolean
}

export interface AnnotationCheck {
  turns: Record<string, TurnAnnotation>
  /** Problems the annotator can repair: unreadable lines, missing turns, structure errors. */
  problems: string[]
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

/** True when `quote` is, apart from case and punctuation, a part of `source`. */
export function quoteInSource(quote: string, source: string): boolean {
  const wanted = normalize(quote)
  return wanted.length > 0 && normalize(source).includes(wanted)
}

export function turnSource(turn: Turn): string {
  const parts = [`${turn.actor} says: "${turn.speech}"`]
  if (turn.emote) parts.push(`emote: ${turn.emote}`)
  if (turn.action) parts.push(`action: ${turn.action}`)
  return parts.join(' | ')
}

export function turnContext(episode: Episode, turnId: string, before = 3): string {
  const index = episode.turns.findIndex(turn => turn.id === turnId)
  return episode.turns.slice(Math.max(0, index - before), Math.max(0, index)).map(turnSource).join('\n')
}

function turnWords(turn: Turn): string {
  return `${turn.speech} ${turn.emote ?? ''} ${turn.action ?? ''}`
}

/** Format and structure checks of one annotator's reply for one episode, with every line's effect. */
export function checkAnnotation(reply: string, episode: Episode, grammar: Grammar, only?: string[]): AnnotationCheck {
  const { lines, problems: unreadable } = parseAnnotation(reply)
  const wanted = episode.turns.filter(turn => !only || only.includes(turn.id))
  const problems = unreadable.map(problem => `Line "${problem.raw}" cannot be read: ${problem.message}.`)
  const listed = [episode.setting.id, ...episode.chars, ...episode.items]
  const turns: Record<string, TurnAnnotation> = {}
  for (const turn of wanted) turns[turn.id] = { turn: turn.id, lines: [], effects: [], unmapped: [], invalid: [], empty: false }
  for (const line of lines) {
    const entry = turns[line.turn]
    const turn = wanted.find(item => item.id === line.turn)
    if (!entry || !turn) { problems.push(`Line "${line.raw}" has the turn id "${line.turn}", which is not one of the turns to annotate.`); continue }
    entry.lines.push(line)
    if (line.kind === 'empty') { entry.empty = true; continue }
    if (line.kind === 'unmapped') {
      if (!quoteInSource(line.quote, turnWords(turn))) problems.push(`Line "${line.raw}": the quoted words are not found in turn ${turn.id}; quote the turn's own words.`)
      entry.unmapped.push({ label: line.label, quote: line.quote })
      continue
    }
    const errors = checkAction(line.action, grammar, { listed })
    if (line.action.subject !== turn.actor) errors.push(`the subject must be the turn's actor ${turn.actor}`)
    if (errors.length) {
      entry.invalid.push({ raw: line.raw, errors })
      problems.push(`Line "${line.raw}": ${errors.join('; ')}.`)
      continue
    }
    const effect = computeEffect(line.action, grammar)
    entry.effects.push({
      line: actionText(line.action), near: line.near, signature: signature(effect),
      words: effectWords(line.action, grammar), verbs: [...verbsUsed(line.action)],
    })
  }
  for (const turn of wanted) {
    const entry = turns[turn.id]!
    if (entry.lines.length === 0) problems.push(`Turn ${turn.id} has no line. Write its lines, or "${turn.id} -" when nothing in it passes the tests.`)
    if (entry.empty && entry.lines.length > 1) problems.push(`Turn ${turn.id} has both "-" and other lines; keep one or the other.`)
  }
  return { turns, problems }
}

export interface TurnAgreement {
  turn: string
  /** Both annotators wrote the turn completely: no UNMAPPED mark, no invalid line. */
  comparable: boolean
  same: boolean
  common: string[]
  onlyA: string[]
  onlyB: string[]
}

/** Compares two annotations of a turn by effect, not by how the lines are written. */
export function compareTurn(a: TurnAnnotation, b: TurnAnnotation): TurnAgreement {
  const setA = new Set(a.effects.map(effect => effect.signature))
  const setB = new Set(b.effects.map(effect => effect.signature))
  const common = [...setA].filter(item => setB.has(item))
  const onlyA = [...setA].filter(item => !setB.has(item))
  const onlyB = [...setB].filter(item => !setA.has(item))
  const complete = (entry: TurnAnnotation): boolean => entry.unmapped.length === 0 && entry.invalid.length === 0 && entry.lines.length > 0
  return { turn: a.turn, comparable: complete(a) && complete(b), same: onlyA.length === 0 && onlyB.length === 0, common, onlyA, onlyB }
}

// ---------- comparison with LIGHT's own action records ----------

export interface LightAction { verb: string; object: string; other?: string }

/** Reads LIGHT's action strings: `get X [from Y]`, `give X to Y`, `put X in Y`, `hit Y`, ... */
export function parseLightAction(text: string): LightAction | undefined {
  const found = /^(get|drop|give|steal|put|eat|drink|wear|wield|remove|hit|hug)\s+(.+)$/.exec(text.trim().toLowerCase())
  if (!found) return undefined
  const verb = found[1]!
  const rest = found[2]!
  const split = verb === 'give' ? / to / : verb === 'get' || verb === 'steal' ? / from / : verb === 'put' ? / (?:in|on) / : undefined
  if (split) {
    const parts = rest.split(split)
    if (parts.length >= 2) return { verb, object: parts[0]!.trim(), other: parts.slice(1).join(' ').trim() }
  }
  return { verb, object: rest.trim() }
}

function slug(text: string): string {
  return text.toLowerCase().replace(/^(a|an|the|some)\s+/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

export type LightOutcome = 'match' | 'unmapped' | 'missing'

/**
 * Was the turn's recorded physical action written down? `match`: some effect names the thing
 * acted on (and, for a transfer, puts it with the right holder). `unmapped`: the annotator
 * marked it as not writable. `missing`: neither.
 */
export function checkLightAction(turn: Turn, annotation: TurnAnnotation): LightOutcome | undefined {
  if (!turn.action) return undefined
  const action = parseLightAction(turn.action)
  if (!action) return undefined
  const object = slug(action.object)
  const other = action.other ? slug(action.other) : undefined
  const mentions = (text: string, name: string): boolean => new RegExp(`:${name}(?![a-z0-9_])`).test(text)
  for (const effect of annotation.effects) {
    if (!mentions(effect.signature, object)) continue
    if (action.verb === 'give' && other) {
      if (effect.signature.includes(`"target":"holder"`) && mentions(effect.signature, other)) return 'match'
      continue
    }
    if (action.verb === 'get' || action.verb === 'steal') {
      if (effect.signature.includes(`"target":"holder"`)) return 'match'
      continue
    }
    if (action.verb === 'put' && other && !mentions(effect.signature, other)) continue
    return 'match'
  }
  const words = normalize(turn.action)
  if (annotation.unmapped.some(mark => normalize(mark.quote).split(' ').some(word => word.length > 2 && words.includes(word)))) return 'unmapped'
  return 'missing'
}

/** True when the turn's emote is written down in some effect, or marked as not writable. */
export function checkLightEmote(turn: Turn, annotation: TurnAnnotation): LightOutcome | undefined {
  if (!turn.emote) return undefined
  const emote = slug(turn.emote)
  if (annotation.effects.some(effect => effect.signature.includes(emote))) return 'match'
  if (annotation.unmapped.some(mark => normalize(mark.quote).includes(normalize(turn.emote!)))) return 'unmapped'
  return 'missing'
}
