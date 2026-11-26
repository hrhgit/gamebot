/*
 * 条件与后果的共同词汇。世界可用这里的状态形状，或在自己的引擎里做适配。
 */
export const matchesAccess = (pattern, key) => {
  if (pattern === key) return true
  if (!/\*|\$[\p{L}_]/u.test(pattern)) return false
  const parts = pattern.match(/\*|\$[\p{L}_][\p{L}\p{N}_]*|[^*$]+|\$/gu) ?? []
  const vars = new Map()
  const regex = parts.map(part => {
    if (part === '*') return '.*'
    if (!part.startsWith('$') || part === '$') return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (vars.has(part)) return `\\k<${vars.get(part)}>`
    const name = `v${vars.size}`
    vars.set(part, name)
    return `(?<${name}>[^(),|]+)`
  }).join('')
  return new RegExp(`^${regex}$`, 'u').test(key)
}

const own = (row, key) => Object.hasOwn(row ?? {}, key)
const nonempty = value => typeof value === 'string' && value.trim() !== ''
const conditionKeys = ['and', 'or', 'not', 'has', 'knows', 'fact', 'compare', 'present', 'remembers', 'custom']
const effectKeys = ['now', 'add', 'set', 'give', 'move', 'learn', 'stage', 'ending']
const comparisons = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b,
  '>=': (a, b) => a >= b, '=': (a, b) => a === b, '!=': (a, b) => a !== b }
const actor = row => row.of ?? 'player'
const number = row => `${row.compare ?? row.add ?? row.set}(${actor(row)})`
const fact = value => value.trim().replace(/^not\s+/, '').replace(/\s*,\s*/g, ',')
const knowledge = row => row.kind === 'thing' ? 'thing' : 'name'
const ref = (kind, key) => `${kind}:${key}`
const has = (values, value) => values instanceof Set ? values.has(value) : values?.includes(value) ?? false
const remove = (values, value) => {
  if (values instanceof Set) values.delete(value)
  else if (values.includes(value)) values.splice(values.indexOf(value), 1)
}
const insert = (values, value) => {
  if (values instanceof Set) values.add(value)
  else if (!values.includes(value)) values.push(value)
}
function operation(row, keys) {
  const found = keys.filter(key => own(row, key))
  if (found.length !== 1) throw new Error('每条条件或后果须填写一个操作')
  return found[0]
}

export function conditionReads(condition, unmarked = () => {}, required = false, positive = true) {
  if (condition === undefined) return []
  if (Array.isArray(condition)) return condition.flatMap(row => conditionReads(row, unmarked, required, positive))
  const op = operation(condition, conditionKeys)
  const key = condition[op]
  if (['and', 'or'].includes(op)) {
    if (!Array.isArray(key)) throw new Error(`${op} 应该是条件数组`)
    return conditionReads(key, unmarked, required, positive)
  }
  if (op === 'not') {
    if (!key || typeof key !== 'object') throw new Error('not 应该包含一个条件')
    return conditionReads(key, unmarked, required, !positive)
  }
  if (!nonempty(key)) throw new Error(`${op} 缺少非空编号或表达式`)
  if (op === 'custom') {
    if (!Array.isArray(condition.reads) || !condition.reads.every(nonempty)) {
      unmarked(key)
      return []
    }
    return required && !positive ? [] : condition.reads
  }
  if (op === 'compare' && (!own(comparisons, condition.op) || !Number.isFinite(condition.to))) {
    throw new Error('compare 需要有效的 op 和数值 to')
  }
  if (op === 'knows' && !['name', 'thing'].includes(condition.kind)) throw new Error('knows 的 kind 要填 name 或 thing')
  if (required) {
    if (op === 'compare' && comparisons[condition.op](0, condition.to) === positive) return []
    if (op === 'fact' ? positive === /^\s*not\s+/.test(key) : !positive && op !== 'compare') return []
  }
  if (op === 'present' && condition.at === undefined) return [...new Set([ref('place', key), 'place:player'])]
  return [op === 'fact' ? ref('fact', fact(key))
    : op === 'compare' ? ref('number', number(condition))
    : op === 'has' ? ref('holder', key)
    : op === 'present' ? ref('place', key)
    : op === 'remembers' ? ref('memory', `${actor(condition)}|${key}`)
    : ref(knowledge(condition), key)]
}

export function effectWrite(effect) {
  const op = operation(effect, effectKeys)
  const key = effect[op]
  if (!nonempty(key)) throw new Error(`${op} 缺少非空编号`)
  if ((op === 'set' && !Number.isFinite(effect.to)) || (op === 'add' && !Number.isFinite(effect.by)))
    throw new Error(`${op} 缺少数值`)
  if ((op === 'move' && !nonempty(effect.to)) || (op === 'give' && effect.to !== null && !nonempty(effect.to)))
    throw new Error(`${op} 缺少去向 to`)
  if (op === 'learn' && !['name', 'thing'].includes(effect.kind)) throw new Error('learn 的 kind 要填 name 或 thing')
  return op === 'now' ? ref('fact', fact(key))
    : op === 'set' || op === 'add' ? ref('number', number(effect))
    : op === 'give' ? ref('holder', key)
    : op === 'move' ? ref('place', key)
    : op === 'learn' ? ref(knowledge(effect), key)
    : op
}

/** state 的 facts、knownNames、knownThings 可用数组或 Set。custom 是函数表，由引擎提供。 */
export function testCondition(condition, state, custom = {}) {
  return bindCondition(condition, state, {}, { custom }) !== null
}

// 规则可以提供语法匹配函数，使事实与记忆条件也能给变量绑定值。
export function bindCondition(condition, state, bindings, context = {}) {
  if (condition === undefined) return bindings
  if (Array.isArray(condition)) return condition.reduce((bound, row) =>
    bound === null ? null : bindCondition(row, state, bound, context), bindings)
  const op = operation(condition, conditionKeys)
  const raw = condition[op]
  const resolve = value => context.resolve?.(value, bindings) ?? value
  const pass = value => value ? bindings : null
  const of = resolve(condition.of ?? (op === 'remembers' ? context.self : undefined) ?? 'player')
  switch (op) {
    case 'and': return bindCondition(raw, state, bindings, context)
    case 'or': {
      for (const row of raw) {
        const matched = bindCondition(row, state, bindings, context)
        if (matched !== null) return matched
      }
      return null
    }
    case 'not': return pass(bindCondition(raw, state, bindings, context) === null)
    case 'has': return pass(state.holders?.[resolve(raw)] === of)
    case 'knows': return pass(has(state[knowledge(condition) === 'thing' ? 'knownThings' : 'knownNames'], resolve(raw)))
    case 'fact': {
      const key = fact(raw)
      const found = context.matchFact ? context.matchFact(key, state.facts ?? [], bindings) :
        pass(has(state.facts, key) || Array.from(state.facts ?? []).some(entry => typeof entry === 'string' && !/^\s*not\s+/.test(entry) && fact(entry) === key))
      return /^\s*not\s+/.test(raw) ? pass(found === null) : found
    }
    case 'compare': return pass(comparisons[condition.op](state.numbers?.[number({ compare: resolve(raw), of })] ?? 0, condition.to))
    case 'present': {
      const at = condition.at === undefined ? state.places?.player : resolve(condition.at)
      return pass(at !== undefined && state.places?.[resolve(raw)] === at)
    }
    case 'remembers': {
      const entries = (state.memory?.[of] ?? []).filter(entry => condition.by === undefined || resolve(condition.by) === entry.by)
      return context.matchMemory ? context.matchMemory(raw, entries, bindings) :
        pass(entries.some(entry => entry.saw === raw || entry.said === raw))
    }
    case 'custom': return pass(own(context.custom, raw) && typeof context.custom[raw] === 'function' && context.custom[raw](state))
  }
}

export function applyEffects(changes, state) {
  for (const effect of changes ?? []) {
    effectWrite(effect)
    const op = operation(effect, effectKeys)
    const value = effect[op]
    switch (op) {
      case 'now':
        if (/^not\s+/.test(value.trim())) {
          const key = fact(value)
          const facts = state.facts ??= []
          for (const existing of [...facts]) if (typeof existing === 'string' && fact(existing) === key) remove(facts, existing)
        } else if (!testCondition({ fact: value }, state)) insert(state.facts ??= [], fact(value))
        break
      case 'add': {
        const numbers = state.numbers ??= Object.create(null)
        const key = number(effect)
        numbers[key] = (Object.hasOwn(numbers, key) ? numbers[key] : 0) + effect.by
        break
      }
      case 'set': Object.defineProperty(state.numbers ??= Object.create(null), number(effect),
        { value: effect.to, writable: true, enumerable: true, configurable: true }); break
      case 'give': Object.defineProperty(state.holders ??= Object.create(null), value,
        { value: effect.to, writable: true, enumerable: true, configurable: true }); break
      case 'move': Object.defineProperty(state.places ??= Object.create(null), value,
        { value: effect.to, writable: true, enumerable: true, configurable: true }); break
      case 'learn': insert(state[knowledge(effect) === 'thing' ? 'knownThings' : 'knownNames'] ??= [], value); break
      case 'stage': case 'ending': state[op] = value; break
    }
  }
  return state
}

export function contentAccess(row, unmarked) {
  const conditions = [row.shown_when, row.needs, row.if, ...(row.check?.bonus ?? []).map(bonus => bonus.when)]
  const names = (row.names ?? []).map(name => ref('name', name))
  const required = [...conditions.flatMap(condition => conditionReads(condition, undefined, true)), ...names]
  const reads = [...conditions.flatMap(condition => conditionReads(condition, unmarked)), ...names,
    ...(row.check?.attribute ? [ref('number', `${row.check.attribute}(${row.check.of ?? 'player'})`)] : [])]
  const changes = row.changes ?? (row.then ?? []).flatMap(effect =>
    ['say', 'do', 'lead'].some(key => own(effect, key)) ? effect.changes ?? [] : [effect])
  const writes = changes.map(effectWrite)
  const sources = changes.filter(effect => !(typeof effect.now === 'string' && /^\s*not\s+/.test(effect.now)) &&
    !(effect.give !== undefined && effect.to === null)).map(effectWrite)
  for (const child of [...Object.values(row.outcomes ?? {}), ...(row.options ?? [])]) {
    const access = contentAccess(child, unmarked)
    reads.push(...access.reads)
    writes.push(...access.writes)
    required.push(...access.required)
    sources.push(...access.sources)
  }
  return { reads: [...new Set(reads)], writes: [...new Set(writes)], required: [...new Set(required)], sources: [...new Set(sources)] }
}
