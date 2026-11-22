// 玩家说话时一个空一个空往下选。这是引擎自带的一份实现，接口和 a1 的 grammar/talk.mjs 一样：
//
//   talkChoices({ grammar, view, listener, draft })
//     → { done: false, slot: { index, name }, choices: [{ id, label, kind: 'word' }] }
//     → { done: true, said: '{tell: ...}' }
//
// draft 是已经选过的 id，从头到尾按顺序。同一 draft、同一 listener，返回的 id 永远一样（重放要这个）。
// 一条空里的词来自世界：人、物品、地方、身份、心情，加上一件事的参数。
// 每个空至少 3 个词，一句话至少 3 个空；凑不够的一种说法直接不端出来。

import { parse, format, parseContent } from '../grammar/parse.mjs'

const TYPE_ORDER = ['tell', 'ask', 'request', 'promise', 'thank']
const TYPE_LABEL = { tell: '告诉', ask: '问', answer: '回答', request: '请', promise: '许诺', thank: '道谢' }
const TYPE_CONTENT = {
  tell: ['fact', 'event'], ask: ['fact', 'event'], answer: ['fact', 'event'],
  request: ['event'], promise: ['event'], thank: ['event'],
}
// 这些句型规定了主语是谁，主语不由玩家挑。
const TYPE_SUBJECT = { request: 'listener', promise: 'speaker', thank: 'listener' }

const MIN_OPTIONS = 3

const getPersons = view => [...(view.persons ?? []), { id: 'player', name: view.player?.name ?? '你' }]
const getItems = view => view.things ?? []
const getPlaces = view => view.places ?? []

const option = (id, label) => ({ id, label: label || id })

function namesOf(view, prefix) {
  return Object.entries(view.names ?? {})
    .filter(([id]) => id.startsWith(prefix))
    .map(([id, name]) => option(id, name))
}

/** 一个空里能选的东西；不够 3 个就返回空，这种说法不端出来。 */
function domain(kind, view) {
  const lists = {
    persons: getPersons(view),
    items: getItems(view),
    places: getPlaces(view),
    things: [...getPersons(view), ...getItems(view)],
    everything: [...getPersons(view), ...getItems(view), ...getPlaces(view)],
    roles: namesOf(view, 'role:'),
    moods: namesOf(view, 'mood:'),
    dreads: namesOf(view, 'dread:'),
    secrets: namesOf(view, 'secret:'),
    doors: getItems(view).filter(item => (view.traits?.[item.id] ?? []).some(trait => trait === 'door' || trait === 'container')),
    foes: getPersons(view).filter(person => (view.traits?.[person.id] ?? []).includes('foe')),
  }
  const seen = new Set()
  const list = (lists[kind] ?? [])
    .filter(item => item && typeof item.id === 'string')
    .filter(item => (seen.has(item.id) ? false : seen.add(item.id)))
    .map(item => option(item.id, item.name))
  return list.length >= MIN_OPTIONS ? list : []
}

const FACT_SHAPES = [
  { name: 'at', domains: ['things', 'places'] },
  { name: 'is', domains: ['persons', 'roles'] },
  { name: 'wants', domains: ['persons', 'things'] },
  { name: 'likes', domains: ['persons', 'things'] },
  { name: 'holder', domains: ['items', 'persons'] },
  { name: 'feels', domains: ['persons', 'moods'] },
  { name: 'fears', domains: ['persons', 'dreads'] },
  { name: 'heading', domains: ['persons', 'places'] },
  { name: 'locked', domains: ['doors'] },
  { name: 'open', domains: ['doors'] },
  { name: 'blocking', domains: ['foes'] },
  { name: 'knows', domains: ['persons', 'secrets'] },
]

/** 世界里现在有、但没有专门写形状的事实（asleep、ending 这些），按它出现的样子推空。 */
function discoveredFacts(view, grammar) {
  const known = new Set(FACT_SHAPES.map(shape => shape.name))
  const found = new Map()
  for (const text of view.facts ?? []) {
    const parsed = readFact(text, grammar)
    if (!parsed || found.has(parsed.name)) continue
    if (known.has(parsed.name)) continue
    found.set(parsed.name, parsed.terms)
  }
  return [...found.entries()].map(([name, terms]) => ({
    name,
    domains: terms.map((term, index) => {
      if (term.kind !== 'thing') return 'everything'
      const category = term.id.split(':')[0]
      return category === 'loc' ? 'places' : category === 'item' ? 'items' : 'persons'
    }),
  }))
}

function readFact(text, grammar) {
  try {
    const content = parseContent(text, grammar)
    return content?.content?.kind === 'fact' ? content.content : null
  } catch {
    return null
  }
}

function termOf(id) {
  const [category, ...rest] = String(id).split(':')
  return { kind: 'thing', category, name: rest.join(':'), id }
}

const termText = term => (term.kind === 'thing' ? term.id : `$${term.name}`)

function contentNode(content) {
  return content.kind === 'fact'
    ? `${content.name}(${content.terms.map(termText).join(', ')})`
    : `${content.subject}: ${content.name}(${content.args.map(arg => `${arg.key}=${termText(arg.value)}`).join(', ')})`
}

function lineOf(type, content) {
  return `{${type}: ${contentNode(content)}}`
}

function parses(line, grammar, listener) {
  try { parse(line, grammar, { speaker: 'player', listener }); return true } catch { return false }
}

/** 这种句型下能说的事：事实按形状，一件事按参数；说话前先过一遍解析器。 */
function predicateOptions(view, listener, type, grammar) {
  const kinds = TYPE_CONTENT[type] ?? ['fact', 'event']
  const fixed = TYPE_SUBJECT[type]
  const out = []

  if (kinds.includes('fact')) {
    const shapes = [...FACT_SHAPES, ...discoveredFacts(view, grammar)]
    for (const shape of shapes) {
      const domains = shape.domains.map(kind => domain(kind, view))
      if (domains.some(list => !list.length)) continue
      const content = { kind: 'fact', name: shape.name, terms: domains.map(list => termOf(list[0].id)) }
      if (!parses(lineOf(type, content), grammar, listener)) continue
      out.push({ id: `p:${shape.name}`, label: shape.label ?? shape.name, kind: 'fact', name: shape.name, domains })
    }
  }

  if (kinds.includes('event')) {
    for (const event of view.events ?? []) {
      const args = []
      let bad = false
      for (const arg of event.args ?? []) {
        const list = (arg.options ?? []).filter(item => item && typeof item.id === 'string')
        if (list.length < MIN_OPTIONS) { bad = true; break }
        args.push({ key: arg.key, label: arg.label ?? arg.key, options: list })
      }
      if (bad || !args.length) continue
      const subject = fixed === 'listener' ? listener : 'player'
      const content = {
        kind: 'event', name: event.name, subject: termOf(subject),
        args: args.map(arg => ({ key: arg.key, value: termOf(arg.options[0].id) })),
      }
      if (!parses(lineOf(type, content), grammar, listener)) continue
      out.push({ id: `e:${event.name}`, label: event.label ?? event.name, kind: 'event', name: event.name, freeSubject: fixed === undefined, args })
    }
  }
  return out
}

function termSlots(view, predicate) {
  const slots = []
  if (predicate.kind === 'fact') {
    predicate.domains.forEach((list, index) => slots.push({ name: index === 0 ? '是谁' : index === 1 ? '还有谁' : `第 ${index + 1} 个词`, options: list }))
    return slots
  }
  if (predicate.freeSubject) slots.push({ name: '谁做的', options: domain('things', view) })
  for (const arg of predicate.args) slots.push({ name: arg.label, options: arg.options })
  return slots
}

/**
 * 走到第几个空、那个空有什么词。
 * 返回 { slot, options } 或 { sentence }（draft 已经填满）。
 */
function walk(view, listener, grammar, draft) {
  const types = TYPE_ORDER.filter(type => predicateOptions(view, listener, type, grammar).length > 0)
  if (!types.length) return { fail: '这个人没有可说的话' }
  if (draft.length === 0) return { slot: { index: 0, name: '句型' }, options: types.map(type => option(`t:${type}`, TYPE_LABEL[type] ?? type)) }

  const type = String(draft[0]).startsWith('t:') ? draft[0].slice(2) : null
  if (!type || !types.includes(type)) return { fail: `不认识的句型选项 ${draft[0]}` }
  const predicates = predicateOptions(view, listener, type, grammar)
  if (draft.length === 1) return { slot: { index: 1, name: '说什么' }, options: predicates.map(item => option(item.id, item.label)) }

  const predicate = predicates.find(item => item.id === draft[1])
  if (!predicate) return { fail: `不认识的选项 ${draft[1]}` }
  const slots = termSlots(view, predicate)
  const terms = draft.slice(2)
  if (terms.length < slots.length) return { slot: { index: terms.length + 2, name: slots[terms.length].name }, options: slots[terms.length].options }

  const content = predicate.kind === 'fact'
    ? { kind: 'fact', name: predicate.name, terms: terms.map(termOf) }
    : (() => {
      let cursor = 0
      const subject = predicate.freeSubject ? terms[cursor++] : (TYPE_SUBJECT[type] === 'listener' ? listener : 'player')
      return {
        kind: 'event', name: predicate.name, subject: termOf(subject),
        args: predicate.args.map(arg => ({ key: arg.key, value: termOf(terms[cursor++] ?? arg.options[0].id) })),
      }
    })()
  const line = lineOf(type, content)
  if (!parses(line, grammar, listener)) return { fail: '这一句解析器不认' }
  return { sentence: format(parse(line, grammar, { speaker: 'player', listener })) }
}

/** 引擎和 a1 的 grammar/talk.mjs 共同的入口。 */
export function talkChoices({ grammar, view, listener, draft }) {
  const result = walk(view, listener, grammar, draft ?? [])
  if (result.fail) throw new Error(result.fail)
  if (result.sentence) return { done: true, said: result.sentence }
  return { done: false, slot: result.slot, choices: result.options.map(item => ({ id: item.id, label: item.label, kind: 'word' })) }
}
