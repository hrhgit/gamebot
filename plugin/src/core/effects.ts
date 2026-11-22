import type { Action, Change, Effect, EffectDef, Grammar, Value, VerbDef } from './types.ts'

function roleValue(action: Action, name: string): Value | undefined {
  return action.roles.find(role => role.name === name)?.value
}

/** Stable JSON with sorted keys, so equal effects always give the same text. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, item]) => item !== undefined)
    return `{${entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/**
 * The text a value contributes to an effect. A nested action counts as a claim: what it
 * would change and record, without who would remember it and without applying it.
 */
export function resolveValue(value: Value, grammar: Grammar): string {
  switch (value.kind) {
    case 'entity': return `${value.type}:${value.name}`
    case 'word': return value.word
    case 'number': return String(value.value)
    case 'string': return JSON.stringify(value.text)
    case 'ask': return '?'
    case 'action': {
      const inner = computeEffect(value.action, grammar)
      return `claim${canonical({ changes: inner.changes, event: inner.event })}`
    }
  }
}

const MISSING = Symbol('missing role')

function resolveTemplate(template: string, action: Action, grammar: Grammar): string | typeof MISSING {
  if (!template.startsWith('$')) return template
  const name = template.slice(1)
  if (name === 'subject') return action.subject
  if (name === 'witnesses') return '$witnesses'
  const value = roleValue(action, name)
  return value === undefined ? MISSING : resolveValue(value, grammar)
}

function guardHolds(when: NonNullable<EffectDef['changes'][number]['when']>, action: Action): boolean {
  const value = roleValue(action, when.role)
  if (when.present !== undefined && (value !== undefined) !== when.present) return false
  if (when.equals !== undefined) {
    if (value === undefined) return false
    const text = value.kind === 'word' ? value.word : value.kind === 'entity' ? `${value.type}:${value.name}` : value.kind === 'number' ? String(value.value) : undefined
    if (text !== when.equals) return false
  }
  return true
}

/** What one action does, read from the effect table. Does not depend on the world state. */
export function computeEffect(action: Action, grammar: Grammar): Effect {
  const definition = grammar.effects[action.verb]
  if (!definition) throw new Error(`verb "${action.verb}" has no entry in the effect table`)
  const changes: Change[] = []
  for (const op of definition.changes) {
    if (op.when && !guardHolds(op.when, action)) continue
    const of = resolveTemplate(op.of, action, grammar)
    const value = resolveTemplate(op.value, action, grammar)
    const toward = op.toward === undefined ? undefined : resolveTemplate(op.toward, action, grammar)
    if (of === MISSING || value === MISSING || toward === MISSING) continue
    changes.push({ op: op.op, target: op.target, of, value, ...(toward === undefined ? {} : { toward }) })
  }
  changes.sort((a, b) => (canonical(a) < canonical(b) ? -1 : 1))
  const event = definition.event && {
    name: definition.event.name,
    args: definition.event.args.map(template => {
      const resolved = resolveTemplate(template, action, grammar)
      return resolved === MISSING ? '_' : resolved
    }),
  }
  const memory = [...new Set(definition.memory
    .map(template => resolveTemplate(template, action, grammar))
    .filter((item): item is string => item !== MISSING))].sort()
  return { changes, event, memory }
}

/** Two lines have the same effect exactly when their signatures are equal. */
export function signature(effect: Effect): string {
  return canonical(effect)
}

// ---------- putting effects into words ----------

// `?` is read by the verb it stands under: under `ask` it is the thing asked for; under any other verb
// that allows it, it is a part the speaker leaves unsaid.
function entityWords(id: string, asked = true): string {
  if (id === '$witnesses') return 'everyone present'
  if (id === '?') return asked ? 'who (this is what is being asked)' : 'someone (the turn does not say who)'
  const colon = id.indexOf(':')
  if (colon < 0) return id.replaceAll('_', ' ')
  const type = id.slice(0, colon)
  const name = id.slice(colon + 1).replaceAll('_', ' ')
  return type === 'kind' ? `the kind "${name}"` : name
}

function valueWords(value: Value, grammar: Grammar, asked: boolean): string {
  switch (value.kind) {
    case 'entity': return entityWords(`${value.type}:${value.name}`)
    case 'word': return value.word.replaceAll('_', ' ')
    case 'number': return String(value.value)
    case 'string': return `"${value.text}"`
    case 'ask': return asked ? 'who or what (this is what is being asked)' : 'somewhere or something (the turn does not say which)'
    case 'action': return `[${sayAction(value.action, grammar, asked)}]`
  }
}

/** Fills a verb's `says` template. A `[...]` part is dropped when a role inside it is absent. */
export function sayAction(action: Action, grammar: Grammar, outer = true): string {
  const verb = grammar.verbs.find(item => item.name === action.verb)
  if (!verb) return `${entityWords(action.subject, outer)} ${action.verb}`
  const asked = verb.question === true ? verb.name === 'ask' : outer
  const fill = (template: string): string | undefined => {
    let missing = false
    const text = template.replace(/\{([a-z_][a-z0-9_]*)\}/g, (_, name: string) => {
      if (name === 'subject') return entityWords(action.subject, outer)
      const value = roleValue(action, name)
      if (value === undefined) { missing = true; return '' }
      return valueWords(value, grammar, asked)
    })
    return missing ? undefined : text
  }
  const withOptional = verb.says.replace(/\[([^\]]*)\]/g, (_, part: string) => fill(part) ?? '')
  return (fill(withOptional) ?? withOptional.replace(/\{[a-z_][a-z0-9_]*\}/g, 'something')).replace(/\s+/g, ' ').trim()
}

function claimWords(text: string): string {
  if (!text.startsWith('claim')) return entityWords(text)
  try {
    const claim = JSON.parse(text.slice(5)) as { changes: Change[]; event: Effect['event'] }
    const parts = claim.changes.map(changeWords)
    if (claim.event) parts.unshift(eventWords(claim.event))
    return `that ${parts.join(', and that ') || 'something unspecified holds'}`
  } catch { return text }
}

function eventWords(event: NonNullable<Effect['event']>): string {
  return `a "${event.name.replaceAll('_', ' ')}" took place involving ${event.args.filter(arg => arg !== '_').map(claimWords).join('; ')}`
}

export function changeWords(change: Change): string {
  const of = claimWords(change.of)
  const value = claimWords(change.value)
  const toward = change.toward ? ` toward ${claimWords(change.toward)}` : ''
  const target = change.target.replaceAll('_', ' ')
  switch (change.op) {
    case 'set': return `the ${target} of ${of} is ${value}`
    case 'add': return `the ${target} of ${of} now includes ${value}`
    case 'remove': return `the ${target} of ${of} is no longer ${value}`
    case 'shift': return `the ${target} of ${of}${toward} moves one step ${value}`
    case 'level': return `the ${target} of ${of}${toward} is at level "${value}"`
  }
}

/** The whole effect of a line as a judging agent reads it: what is done, then what changes. */
export function effectWords(action: Action, grammar: Grammar): string {
  const effect = computeEffect(action, grammar)
  const said = sayAction(action, grammar)
  const after = effect.changes.map(changeWords)
  return after.length ? `${said}. As a result: ${after.join('; ')}.` : `${said}.`
}

/** A verb's effect in general terms, for the grammar shown to annotators and the proposer. */
export function describeEffect(verb: VerbDef, definition: EffectDef): string {
  const name = (template: string): string => template.startsWith('$') ? `{${template.slice(1)}}` : template
  const parts = definition.changes.map(op => {
    const guard = op.when ? ` (only when ${op.when.role}${op.when.equals !== undefined ? ` is ${op.when.equals}` : op.when.present === false ? ' is absent' : ' is given'})` : ''
    const toward = op.toward ? ` toward ${name(op.toward)}` : ''
    const target = op.target
    const body = op.op === 'set' ? `${target} of ${name(op.of)} becomes ${name(op.value)}`
      : op.op === 'add' ? `${name(op.value)} is added to ${target} of ${name(op.of)}`
      : op.op === 'remove' ? `${name(op.value)} is removed from ${target} of ${name(op.of)}`
      : op.op === 'shift' ? `${target} of ${name(op.of)}${toward} moves one step ${op.value}`
      : `${target} of ${name(op.of)}${toward} is set to ${name(op.value)}`
    return body + guard
  })
  const record = definition.event
    ? `recorded as "${definition.event.name}"; remembered by ${definition.memory.map(name).join(', ') || 'no one'}`
    : 'states how things are; nothing is recorded as having happened'
  return `${parts.length ? `${parts.join('; ')}. ` : 'changes no tracked fact or number. '}${verb.name} is ${record}.`
}
