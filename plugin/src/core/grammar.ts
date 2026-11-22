import { describeEffect } from './effects.ts'
import { ENTITY_TYPES } from './parse.ts'
import type { Action, EffectDef, Grammar, PatchChanges, PatchLayer, Proposal, RoleDef, ValueKind, VerbDef } from './types.ts'

const NAME = /^[a-z][a-z0-9_]{0,31}$/
const VALUE_KINDS: ValueKind[] = ['char', 'group', 'item', 'loc', 'kind', 'word', 'number', 'string', 'action']

/**
 * The starting grammar. It only demonstrates the entry formats with four verbs and four
 * facts; everything else is meant to be added by patches.
 */
export function seedGrammar(): Grammar {
  return {
    version: 1,
    state: {
      facts: [
        { name: 'location', shape: 'one', of: 'a character, group or item', value: 'a place, or what it is in or on', meaning: 'where it is' },
        { name: 'holder', shape: 'one', of: 'an item', value: 'a character or group', meaning: 'who has it' },
        { name: 'knows', shape: 'many', of: 'a character or group', value: 'something it has been told or has seen', meaning: 'what it knows or takes to be so' },
        { name: 'happened', shape: 'many', of: 'the world', value: 'an event', meaning: 'what has happened; every recorded event is added here by the engine itself' },
      ],
      numbers: [],
    },
    roles: [
      { name: 'place', meaning: 'the place moved to', kinds: ['loc', 'item', 'char', 'group'] },
      { name: 'to', meaning: 'who receives or is addressed', kinds: ['char', 'group'] },
      { name: 'thing', meaning: 'the thing acted on', kinds: ['item'] },
      { name: 'content', meaning: 'what is said or asked: another action in braces', kinds: ['action'] },
    ],
    verbs: [
      {
        name: 'go', meaning: 'Move oneself to a place.',
        roles: [{ name: 'place', required: true }],
        says: '{subject} goes to {place}',
        examples: [{ text: '"I am off to the stables." (the groom)', line: 'char:groom: go(place=loc:stables)' }],
      },
      {
        name: 'give', meaning: 'Hand over to someone a thing one has.',
        roles: [{ name: 'to', required: true }, { name: 'thing', required: true }],
        says: '{subject} gives {thing} to {to}',
        examples: [{ text: '"Here, take this coin." (the merchant, to the beggar)', line: 'char:merchant: give(to=char:beggar, thing=item:coin)' }],
      },
      {
        name: 'tell', meaning: 'State to someone that something is so or has happened. The content is another action in braces.',
        roles: [{ name: 'to', required: true }, { name: 'content', required: true }],
        says: '{subject} tells {to}: {content}',
        examples: [{ text: '"The smith went to the forge." (the maid, to the guard)', line: 'char:maid: tell(to=char:guard, content={char:smith: go(place=loc:forge)})' }],
      },
      {
        name: 'ask', meaning: 'Ask someone a question. The content is an action in braces with `?` in place of what is asked for, also in place of its subject when the question is who does it; without a `?` the question is whether the content is so.',
        roles: [{ name: 'to', required: true }, { name: 'content', required: true }],
        question: true,
        says: '{subject} asks {to}: {content}',
        examples: [{ text: '"Who did you give the key to?" (the guard, to the maid)', line: 'char:guard: ask(to=char:maid, content={char:maid: give(to=?, thing=item:key)})' }],
      },
    ],
    effects: {
      go: {
        changes: [{ op: 'set', target: 'location', of: '$subject', value: '$place' }],
        event: { name: 'go', args: ['$subject', '$place'] },
        memory: ['$subject', '$witnesses'],
      },
      give: {
        changes: [{ op: 'set', target: 'holder', of: '$thing', value: '$to' }],
        event: { name: 'give', args: ['$subject', '$thing', '$to'] },
        memory: ['$subject', '$to', '$witnesses'],
      },
      tell: {
        changes: [{ op: 'add', target: 'knows', of: '$to', value: '$content' }],
        event: { name: 'tell', args: ['$subject', '$to', '$content'] },
        memory: ['$subject', '$to'],
      },
      ask: {
        changes: [],
        event: { name: 'ask', args: ['$subject', '$to', '$content'] },
        memory: ['$subject', '$to'],
      },
    },
  }
}

export function grammarSize(grammar: Grammar): { verbs: number; roles: number; facts: number; numbers: number; effects: number } {
  return {
    verbs: grammar.verbs.length, roles: grammar.roles.length,
    facts: grammar.state.facts.length, numbers: grammar.state.numbers.length,
    effects: Object.keys(grammar.effects).length,
  }
}

// ---------- structure check of one written action ----------

export interface StructureContext {
  /** Entity ids listed for the episode; used to catch a second id for a listed entity. */
  listed: string[]
}

function checkActionInner(action: Action, grammar: Grammar, context: StructureContext, askAllowed: boolean, errors: string[]): void {
  if (action.subject === '?') { if (!askAllowed) errors.push(`"?" may stand as subject only inside the content of a question verb, not in "?: ${action.verb}(...)"`) }
  else checkEntity(action.subject, context, errors)
  const verb = grammar.verbs.find(item => item.name === action.verb)
  if (!verb) { errors.push(`"${action.verb}" is not a verb of the grammar`); return }
  const seen = new Set<string>()
  for (const { name, value } of action.roles) {
    if (seen.has(name)) errors.push(`role "${name}" is written twice in ${action.verb}(...)`)
    seen.add(name)
    if (!verb.roles.some(role => role.name === name)) { errors.push(`"${name}" is not a role of the verb "${action.verb}"`); continue }
    const role = grammar.roles.find(item => item.name === name)
    if (!role) { errors.push(`role "${name}" has no definition`); continue }
    const inQuestion = askAllowed || verb.question === true
    if (value.kind === 'ask') {
      if (!inQuestion) errors.push(`"?" may only stand inside the content of a question verb, not in ${action.verb}(${name}=?)`)
      continue
    }
    const kind: ValueKind = value.kind === 'entity' ? value.type as ValueKind : value.kind
    if (!role.kinds.includes(kind)) {
      errors.push(`role "${name}" takes ${role.kinds.map(kindWords).join(' or ')}, but ${action.verb}(${name}=...) gives ${kindWords(kind)}`)
      continue
    }
    if (value.kind === 'word' && role.words && !role.words.includes(value.word)) errors.push(`"${value.word}" is not a listed word for role "${name}" (listed: ${role.words.join(', ')})`)
    if (value.kind === 'entity') checkEntity(`${value.type}:${value.name}`, context, errors)
    if (value.kind === 'action') checkActionInner(value.action, grammar, context, inQuestion, errors)
  }
  for (const role of verb.roles) if (role.required && !seen.has(role.name)) errors.push(`${action.verb}(...) needs the role "${role.name}"`)
}

function checkEntity(id: string, context: StructureContext, errors: string[]): void {
  const [type, name] = id.split(':') as [string, string]
  if (!(ENTITY_TYPES as readonly string[]).includes(type)) { errors.push(`"${id}" has an unknown entity type`); return }
  if (context.listed.includes(id)) return
  const twin = context.listed.find(listed => listed.split(':')[1] === name)
  if (twin) errors.push(`"${id}" names a listed entity whose id is "${twin}"`)
}

/** Checks a written action against the grammar. An empty result means the structure is valid. */
export function checkAction(action: Action, grammar: Grammar, context: StructureContext): string[] {
  const errors: string[] = []
  checkActionInner(action, grammar, context, false, errors)
  return errors
}

/** Counts how often verbs and roles are used, nested actions included. */
export function countUsage(action: Action, usage: { verbs: Record<string, number>; roles: Record<string, number> }): void {
  usage.verbs[action.verb] = (usage.verbs[action.verb] ?? 0) + 1
  for (const role of action.roles) {
    usage.roles[role.name] = (usage.roles[role.name] ?? 0) + 1
    if (role.value.kind === 'action') countUsage(role.value.action, usage)
  }
}

export function verbsUsed(action: Action, into: Set<string> = new Set()): Set<string> {
  into.add(action.verb)
  for (const role of action.roles) if (role.value.kind === 'action') verbsUsed(role.value.action, into)
  return into
}

// ---------- patches ----------

export interface PatchItems { verbs: string[]; roles: string[]; facts: string[]; numbers: string[]; changedVerbs: string[] }
export interface PatchCheck { errors: string[]; candidate: Grammar; items: PatchItems }

function templateRefs(template: string): string[] {
  return template.startsWith('$') ? [template.slice(1)] : []
}

function checkEffect(verb: VerbDef, effect: EffectDef, grammar: Grammar, errors: string[]): void {
  const where = `effect of "${verb.name}"`
  if (!effect || !Array.isArray(effect.changes) || !Array.isArray(effect.memory)) { errors.push(`${where}: must have "changes" (a list), "event" (an object or null) and "memory" (a list)`); return }
  const roleNames = new Set(verb.roles.map(role => role.name))
  const used = new Set<string>()
  const checkTemplate = (template: unknown, place: string, allowWitnesses = false): void => {
    if (typeof template !== 'string' || !template) { errors.push(`${where}: ${place} must be a non-empty string`); return }
    for (const ref of templateRefs(template)) {
      if (ref === 'subject') continue
      if (ref === 'witnesses') { if (!allowWitnesses) errors.push(`${where}: $witnesses may only stand in "memory"`); continue }
      if (!roleNames.has(ref)) errors.push(`${where}: ${place} names "$${ref}", which is not a role of the verb`)
      used.add(ref)
    }
  }
  for (const op of effect.changes) {
    const fact = grammar.state.facts.find(item => item.name === op.target)
    const number = grammar.state.numbers.find(item => item.name === op.target)
    if (!fact && !number) { errors.push(`${where}: "${op.target}" is not a fact or number on the list`); continue }
    if (op.target === 'happened') errors.push(`${where}: do not write to "happened"; use "event" instead`)
    if (op.op === 'set' && fact?.shape !== 'one') errors.push(`${where}: "set" needs a fact with one value; "${op.target}" is not`)
    else if (op.op === 'add' && fact?.shape !== 'many') errors.push(`${where}: "add" needs a fact with many values; "${op.target}" is not`)
    else if (op.op === 'remove' && !fact) errors.push(`${where}: "remove" needs a fact; "${op.target}" is a number`)
    else if ((op.op === 'shift' || op.op === 'level') && !number) errors.push(`${where}: "${op.op}" needs a number; "${op.target}" is a fact`)
    else if (!['set', 'add', 'remove', 'shift', 'level'].includes(op.op)) errors.push(`${where}: unknown op "${String(op.op)}"`)
    if (op.op === 'shift' && op.value !== 'up' && op.value !== 'down') errors.push(`${where}: "shift" takes the value "up" or "down"`)
    if (op.op === 'level' && number && !op.value.startsWith('$') && !number.levels.includes(op.value)) errors.push(`${where}: "${op.value}" is not a level of "${op.target}"`)
    if (op.toward !== undefined && !number?.toward) errors.push(`${where}: "toward" only applies to a number held toward someone or something`)
    checkTemplate(op.of, `"of" of a change to ${op.target}`)
    checkTemplate(op.value, `"value" of a change to ${op.target}`)
    if (op.toward !== undefined) checkTemplate(op.toward, `"toward" of a change to ${op.target}`)
    if (op.when) {
      if (!roleNames.has(op.when.role)) errors.push(`${where}: "when" names "${op.when.role}", which is not a role of the verb`)
      used.add(op.when.role)
    }
  }
  if (effect.event) {
    if (!NAME.test(effect.event.name ?? '')) errors.push(`${where}: the event name must be lower case words joined by "_"`)
    if (!Array.isArray(effect.event.args)) errors.push(`${where}: the event needs a list "args"`)
    else effect.event.args.forEach((template, index) => checkTemplate(template, `event argument ${index + 1}`))
  }
  effect.memory.forEach((template, index) => checkTemplate(template, `memory entry ${index + 1}`, true))
  if (!effect.event && effect.changes.length === 0) errors.push(`${where}: a verb must change something or be recorded as an event`)
  for (const role of roleNames) if (!used.has(role)) errors.push(`${where}: the role "${role}" appears nowhere in the changes or the event, so writing it could never matter`)
}

function checkSays(verb: VerbDef, errors: string[]): void {
  if (typeof verb.says !== 'string' || !verb.says.includes('{subject}')) { errors.push(`verb "${verb.name}": "says" must be a sentence template containing {subject}`); return }
  for (const found of verb.says.matchAll(/\{([^}]*)\}/g)) {
    const name = found[1]!
    if (name !== 'subject' && !verb.roles.some(role => role.name === name)) errors.push(`verb "${verb.name}": "says" names {${name}}, which is not a role of the verb`)
  }
  for (const role of verb.roles) if (!verb.says.includes(`{${role.name}}`)) errors.push(`verb "${verb.name}": "says" must mention {${role.name}} (put optional roles in [square brackets])`)
}

const ALLOWED: Record<PatchLayer, (keyof PatchChanges)[]> = {
  list: ['add_facts', 'add_numbers'],
  grammar: ['add_roles', 'add_verbs', 'add_verb_roles', 'set_effects'],
  effects: ['set_effects'],
}

/** Checks a patch against the current base and builds the candidate base it would give. */
export function checkPatch(grammar: Grammar, proposal: Proposal): PatchCheck {
  const errors: string[] = []
  const candidate = structuredClone(grammar)
  candidate.version = grammar.version + 1
  const items: PatchItems = { verbs: [], roles: [], facts: [], numbers: [], changedVerbs: [] }
  const layer = proposal.layer
  const changes = proposal.changes ?? {}
  if (!layer || !(layer in ALLOWED)) return { errors: ['"layer" must be "list", "grammar" or "effects"'], candidate, items }
  const given = (Object.keys(changes) as (keyof PatchChanges)[]).filter(key => Array.isArray(changes[key]) && changes[key]!.length > 0)
  for (const key of given) if (!ALLOWED[layer].includes(key)) errors.push(`a patch to the ${layer} layer may not contain "${key}"`)
  if (given.length === 0) errors.push('the patch changes nothing')
  if (errors.length) return { errors, candidate, items }

  const taken = new Set([...grammar.state.facts.map(item => item.name), ...grammar.state.numbers.map(item => item.name)])
  for (const fact of changes.add_facts ?? []) {
    if (!NAME.test(fact.name ?? '')) errors.push(`fact name "${fact.name}" must be lower case words joined by "_"`)
    else if (taken.has(fact.name)) errors.push(`"${fact.name}" is already on the list`)
    if (fact.shape !== 'one' && fact.shape !== 'many') errors.push(`fact "${fact.name}": "shape" must be "one" or "many"`)
    if (!fact.meaning || !fact.of || !fact.value) errors.push(`fact "${fact.name}": "of", "value" and "meaning" must be filled in`)
    taken.add(fact.name)
    candidate.state.facts.push({ name: fact.name, shape: fact.shape, of: fact.of, value: fact.value, meaning: fact.meaning })
    items.facts.push(fact.name)
  }
  for (const number of changes.add_numbers ?? []) {
    if (!NAME.test(number.name ?? '')) errors.push(`number name "${number.name}" must be lower case words joined by "_"`)
    else if (taken.has(number.name)) errors.push(`"${number.name}" is already on the list`)
    if (!Array.isArray(number.levels) || number.levels.length < 2 || new Set(number.levels).size !== number.levels.length || number.levels.some(level => !NAME.test(level))) errors.push(`number "${number.name}": "levels" must be at least two different words, lowest first`)
    if (!number.meaning || !number.of) errors.push(`number "${number.name}": "of" and "meaning" must be filled in`)
    taken.add(number.name)
    candidate.state.numbers.push({ name: number.name, of: number.of, toward: number.toward === true, levels: number.levels ?? [], meaning: number.meaning })
    items.numbers.push(number.name)
  }

  for (const role of changes.add_roles ?? []) {
    if (!NAME.test(role.name ?? '')) errors.push(`role name "${role.name}" must be lower case words joined by "_"`)
    else if (candidate.roles.some(item => item.name === role.name)) errors.push(`role "${role.name}" already exists`)
    else if (role.name === 'subject' || role.name === 'witnesses') errors.push(`"${role.name}" is reserved`)
    if (!Array.isArray(role.kinds) || role.kinds.length === 0 || role.kinds.some(kind => !VALUE_KINDS.includes(kind))) errors.push(`role "${role.name}": "kinds" must be a non-empty list out of ${VALUE_KINDS.join(', ')}`)
    else if (role.kinds.includes('word') && (!Array.isArray(role.words) || role.words.length === 0 || role.words.some(word => !NAME.test(word)))) errors.push(`role "${role.name}": a role that takes plain words must list them in "words"`)
    if (!role.meaning) errors.push(`role "${role.name}": "meaning" must be filled in`)
    const clean: RoleDef = { name: role.name, meaning: role.meaning, kinds: role.kinds ?? [] }
    if (role.kinds?.includes('word') && role.words) clean.words = role.words
    candidate.roles.push(clean)
    items.roles.push(role.name)
  }

  for (const added of changes.add_verbs ?? []) {
    const verb: VerbDef = {
      name: added.name, meaning: added.meaning, roles: (added.roles ?? []).map(role => ({ name: role.name, required: role.required === true })),
      ...(added.question === true ? { question: true } : {}), says: added.says, examples: [],
    }
    if (!NAME.test(verb.name ?? '')) { errors.push(`verb name "${verb.name}" must be lower case words joined by "_"`); continue }
    if (candidate.verbs.some(item => item.name === verb.name)) { errors.push(`verb "${verb.name}" already exists`); continue }
    if (!verb.meaning) errors.push(`verb "${verb.name}": "meaning" must be filled in`)
    for (const role of verb.roles) if (!candidate.roles.some(item => item.name === role.name)) errors.push(`verb "${verb.name}": role "${role.name}" is not defined; define it under "add_roles" or use an existing role`)
    if (new Set(verb.roles.map(role => role.name)).size !== verb.roles.length) errors.push(`verb "${verb.name}": a role is listed twice`)
    checkSays(verb, errors)
    checkEffect(verb, added.effect, candidate, errors)
    candidate.verbs.push(verb)
    if (added.effect) candidate.effects[verb.name] = added.effect
    items.verbs.push(verb.name)
  }

  const extended = new Set<string>()
  for (const extra of changes.add_verb_roles ?? []) {
    const verb = candidate.verbs.find(item => item.name === extra.verb)
    if (!verb) { errors.push(`add_verb_roles: verb "${extra.verb}" does not exist`); continue }
    if (!candidate.roles.some(item => item.name === extra.role)) { errors.push(`add_verb_roles: role "${extra.role}" is not defined`); continue }
    if (verb.roles.some(role => role.name === extra.role)) { errors.push(`add_verb_roles: verb "${extra.verb}" already has the role "${extra.role}"`); continue }
    if (extra.required === true) errors.push(`add_verb_roles: a role added to an existing verb must be optional, or lines already written would become invalid`)
    verb.roles.push({ name: extra.role, required: false })
    extended.add(verb.name)
    if (!items.changedVerbs.includes(verb.name)) items.changedVerbs.push(verb.name)
    if (!items.roles.includes(extra.role)) items.roles.push(extra.role)
  }

  const reset = new Set<string>()
  for (const change of changes.set_effects ?? []) {
    const verb = candidate.verbs.find(item => item.name === change.verb)
    if (!verb) { errors.push(`set_effects: verb "${change.verb}" does not exist`); continue }
    if (layer === 'grammar' && !extended.has(verb.name)) { errors.push(`set_effects: in a grammar patch only the effect of a verb that gets a new role may be rewritten ("${verb.name}" does not)`); continue }
    if (change.says !== undefined) verb.says = change.says
    checkEffect(verb, change.effect, candidate, errors)
    if (change.effect) candidate.effects[verb.name] = change.effect
    reset.add(verb.name)
    if (!items.changedVerbs.includes(verb.name)) items.changedVerbs.push(verb.name)
  }
  for (const name of extended) {
    const verb = candidate.verbs.find(item => item.name === name)!
    if (!reset.has(name)) errors.push(`verb "${name}" gets a new role, so its effect must be rewritten under "set_effects" to use that role`)
    checkSays(verb, errors)
  }
  return { errors: [...new Set(errors)], candidate, items }
}

// ---------- the grammar in words, as shown to agents ----------

export function kindWords(kind: ValueKind): string {
  switch (kind) {
    case 'char': return 'a character id (char:…)'
    case 'group': return 'a group id (group:…)'
    case 'item': return 'an item id (item:…)'
    case 'loc': return 'a place id (loc:…)'
    case 'kind': return 'a kind id (kind:…)'
    case 'word': return 'a listed word'
    case 'number': return 'a number'
    case 'string': return 'a quoted string'
    case 'action': return 'another action in braces'
  }
}

export function renderStateList(grammar: Grammar): string {
  const facts = grammar.state.facts.map(fact => `- ${fact.name}: ${fact.meaning}. Kept for ${fact.of}; ${fact.shape === 'one' ? 'one value' : 'any number of values'}: ${fact.value}.`)
  const numbers = grammar.state.numbers.map(number => `- ${number.name}: ${number.meaning}. Kept for ${number.of}${number.toward ? ', toward someone or something' : ''}. Levels, lowest first: ${number.levels.join(', ')}.`)
  return `Facts:\n\n${facts.join('\n')}\n\nNumbers:\n\n${numbers.length ? numbers.join('\n') : '- (none yet)'}`
}

export function renderVerbs(grammar: Grammar): string {
  return grammar.verbs.map(verb => {
    const effect = grammar.effects[verb.name]
    const roles = verb.roles.map(({ name, required }) => {
      const role = grammar.roles.find(item => item.name === name)
      const takes = role ? role.kinds.map(kind => kind === 'word' && role.words ? `one of the words ${role.words.join(', ')}` : kindWords(kind)).join(' or ') : 'unknown'
      return `- ${name} (${required ? 'required' : 'optional'}): ${role?.meaning ?? ''}. Value: ${takes}.`
    })
    const examples = verb.examples.map(example => `Example: ${example.text} → \`${example.line}\``)
    return [
      `### ${verb.name}(${verb.roles.map(role => role.name).join(', ')})`,
      verb.meaning,
      ...roles,
      effect ? `What it does: ${describeEffect(verb, effect)}` : '',
      ...examples,
    ].filter(Boolean).join('\n')
  }).join('\n\n')
}
