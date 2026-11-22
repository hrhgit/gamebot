import type { Action, Line, ParseProblem, Value } from './types.ts'

export const ENTITY_TYPES = ['char', 'group', 'item', 'loc', 'kind'] as const
const TURN_ID = /^[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*/
const NAME = /^[a-z0-9][a-z0-9_']*/
const WORD = /^[a-z_][a-z0-9_]*/
const NUMBER = /^-?\d+(?:\.\d+)?/

class Reader {
  pos = 0
  readonly text: string
  constructor(text: string) { this.text = text }
  get rest(): string { return this.text.slice(this.pos) }
  ws(): void { while (this.text[this.pos] === ' ' || this.text[this.pos] === '\t') this.pos++ }
  eat(token: string): boolean {
    if (this.text.startsWith(token, this.pos)) { this.pos += token.length; return true }
    return false
  }
  expect(token: string): void {
    if (!this.eat(token)) throw new Error(`expected "${token}" at column ${this.pos + 1}, found "${this.rest.slice(0, 12)}"`)
  }
  match(pattern: RegExp): string | undefined {
    const found = pattern.exec(this.rest)
    if (!found) return undefined
    this.pos += found[0].length
    return found[0]
  }
  get done(): boolean { return this.pos >= this.text.length }
}

function readEntity(reader: Reader): string | undefined {
  for (const type of ENTITY_TYPES) {
    if (reader.text.startsWith(`${type}:`, reader.pos)) {
      const start = reader.pos
      reader.pos += type.length + 1
      const name = reader.match(NAME)
      if (!name) { reader.pos = start; throw new Error(`entity id "${type}:" has no valid name at column ${start + 1}`) }
      return `${type}:${name}`
    }
  }
  return undefined
}

function readValue(reader: Reader): Value {
  reader.ws()
  if (reader.eat('?')) return { kind: 'ask' }
  if (reader.eat('{')) {
    const action = readAction(reader)
    reader.ws()
    reader.expect('}')
    return { kind: 'action', action }
  }
  if (reader.eat('"')) {
    const end = reader.text.indexOf('"', reader.pos)
    if (end < 0) throw new Error('quoted string is not closed')
    const text = reader.text.slice(reader.pos, end)
    reader.pos = end + 1
    return { kind: 'string', text }
  }
  const entity = readEntity(reader)
  if (entity) { const [type, name] = entity.split(':') as [string, string]; return { kind: 'entity', type, name } }
  const number = reader.match(NUMBER)
  if (number !== undefined && !/^[a-z_]/.test(reader.rest)) return { kind: 'number', value: Number(number) }
  if (number !== undefined) reader.pos -= number.length
  const word = reader.match(WORD)
  if (word) return { kind: 'word', word }
  throw new Error(`cannot read a value at column ${reader.pos + 1}: "${reader.rest.slice(0, 16)}"`)
}

function readAction(reader: Reader): Action {
  reader.ws()
  // `?` stands for the doer when a question asks who does something; the structure check allows it only inside a question.
  const subject = reader.eat('?') ? '?' : readEntity(reader)
  if (!subject) throw new Error(`expected an entity id as subject at column ${reader.pos + 1}`)
  reader.expect(':')
  reader.ws()
  const verb = reader.match(WORD)
  if (!verb) throw new Error(`expected a verb at column ${reader.pos + 1}`)
  reader.expect('(')
  const roles: Action['roles'] = []
  reader.ws()
  if (!reader.eat(')')) {
    for (;;) {
      reader.ws()
      const name = reader.match(WORD)
      if (!name) throw new Error(`expected a role name at column ${reader.pos + 1}`)
      reader.ws()
      reader.expect('=')
      roles.push({ name, value: readValue(reader) })
      reader.ws()
      if (reader.eat(')')) break
      reader.expect(',')
    }
  }
  return { subject, verb, roles }
}

/** Parses one action written without a turn id, e.g. `char:a: give(to=char:b, thing=item:c)`. */
export function parseAction(text: string): Action {
  const reader = new Reader(text.trim())
  const action = readAction(reader)
  reader.ws()
  if (!reader.done) throw new Error(`unexpected text after the action: "${reader.rest.slice(0, 20)}"`)
  return action
}

/** Parses one annotation line with its turn id. */
export function parseLine(raw: string): Line {
  const text = raw.trim()
  const reader = new Reader(text)
  const turn = reader.match(TURN_ID)
  if (!turn) throw new Error('line does not start with a turn id')
  if (reader.done) throw new Error('nothing follows the turn id')
  if (reader.text[reader.pos] !== ' ') throw new Error('a space must follow the turn id')
  reader.ws()
  if (reader.rest === '-') return { kind: 'empty', turn, raw: text }
  if (reader.eat('UNMAPPED')) {
    const parts = reader.rest.split('|').map(part => part.trim())
    if (parts.length !== 3 || parts[0] !== '') throw new Error('an UNMAPPED line has the form: <turn id> UNMAPPED | <label> | "<words from the turn>"')
    const label = parts[1]!
    const quoted = /^"(.*)"$/.exec(parts[2]!)
    if (!label) throw new Error('the UNMAPPED label is empty')
    if (!quoted || !quoted[1]) throw new Error('the UNMAPPED quote must be words from the turn inside double quotes')
    return { kind: 'unmapped', turn, label, quote: quoted[1], raw: text }
  }
  let near = false
  if (reader.eat('~')) { near = true; reader.ws() }
  const action = readAction(reader)
  reader.ws()
  if (!reader.done) throw new Error(`unexpected text after the action: "${reader.rest.slice(0, 20)}"`)
  return { kind: 'action', turn, near, action, raw: text }
}

/** Takes the first fenced block of a reply, or the whole reply when it has none. */
export function fencedBlock(reply: string): string {
  const found = /```[a-zA-Z]*\s*\n([\s\S]*?)```/.exec(reply)
  if (found) return found[1]!
  const open = /```[a-zA-Z]*\s*\n([\s\S]*)$/.exec(reply)
  return open ? open[1]! : reply
}

export function parseAnnotation(reply: string): { lines: Line[]; problems: ParseProblem[] } {
  const lines: Line[] = []
  const problems: ParseProblem[] = []
  fencedBlock(reply).split(/\r?\n/).forEach((raw, index) => {
    if (!raw.trim()) return
    try { lines.push(parseLine(raw)) } catch (error) {
      problems.push({ line: index + 1, raw: raw.trim(), message: error instanceof Error ? error.message : String(error) })
    }
  })
  return { lines, problems }
}

export function valueText(value: Value): string {
  switch (value.kind) {
    case 'entity': return `${value.type}:${value.name}`
    case 'word': return value.word
    case 'number': return String(value.value)
    case 'string': return `"${value.text}"`
    case 'ask': return '?'
    case 'action': return `{${actionText(value.action)}}`
  }
}

export function actionText(action: Action): string {
  return `${action.subject}: ${action.verb}(${action.roles.map(role => `${role.name}=${valueText(role.value)}`).join(', ')})`
}

/** Extracts the first JSON object of a model reply. */
export function parseJsonReply<T>(reply: string): T {
  const fenced = /```(?:json)?\s*\n([\s\S]*?)```/.exec(reply)
  const candidates = fenced ? [fenced[1]!, reply] : [reply]
  for (const candidate of candidates) {
    const start = candidate.indexOf('{')
    const end = candidate.lastIndexOf('}')
    if (start < 0 || end <= start) continue
    try { return JSON.parse(candidate.slice(start, end + 1)) as T } catch { /* try the next candidate */ }
  }
  throw new Error('the reply holds no JSON object that can be read')
}
