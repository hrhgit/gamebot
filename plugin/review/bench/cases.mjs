// 从规则条件造局面，比较同一个触发在布置前后的回应。
import { readdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual as equal } from 'node:util'
import { branchActions } from './actions.mjs'
import { caseEvidence, caseEvidenceWarning } from './case-evidence.mjs'
import { argsFor, cli, errorText, localFile, outputDirectory, readJSON, requireOption, withLock, writeJSON, writeText } from './files.mjs'
import { openWorld } from './kit-loader.mjs'

const categories = ['成对', '本来就成立', '被抢答', '触发不了', '造不出', '认不出']
const player = 'player'
const actor = id => ({ kind: 'thing', id, category: id === player ? 'char' : id.split(':')[0], name: id.split(':').at(-1) })
const conditions = (list, first = false) => (list ?? []).flatMap(c => Array.isArray(c?.all) ? conditions(c.all, first)
  : Array.isArray(c?.any) ? conditions(first ? c.any.slice(0, 1) : c.any, first) : c?.not ? first ? [] : conditions([c.not]) : [c])
const factRefs = fact => fact.match(/\bitem:[\w-]+/g) ?? [fact.trim().match(/^(?:not\s+)?([\w-]+)\s*\(/)?.[1]].filter(Boolean)
const compare = { '>': (a, b) => a > b, '>=': (a, b) => a >= b, '<': (a, b) => a < b, '<=': (a, b) => a <= b,
  '=': (a, b) => a === b, '==': (a, b) => a === b, '!=': (a, b) => a !== b }
const converse = { '>': '<=', '>=': '<', '<': '>=', '<=': '>', '=': '!=', '==': '!=', '!=': '=' }
const sameResponse = row => equal([row.on, row.onPrefixes], [row.off, row.offPrefixes])

function readRules(world) {
  return readdirSync(localFile(world, 'rules')).filter(file => file.endsWith('.json')).sort().flatMap(file => {
    const source = readJSON(localFile(world, `rules/${file}`))
    if (file === 'base.json' && source?.rule_shape && Array.isArray(source.rules_example) && !source.rules) return []
    const rules = Array.isArray(source) ? source : source?.rules
    if (!Array.isArray(rules) || rules.some(rule => typeof rule?.id !== 'string' || !rule.id ||
        ![].concat(rule.who).every(who => typeof who === 'string' && who) || ![].concat(rule.who).length ||
        (rule.if !== undefined && !Array.isArray(rule.if)) || (rule.then !== undefined && !Array.isArray(rule.then)))) {
      throw new Error(`${file} 的规则清单格式有误`)
    }
    return rules.map(rule => ({ ...rule, file }))
  })
}

async function ruleTools(world) {
  const into = file => import(pathToFileURL(localFile(world, file)).href)
  const { read, match, fill, write } = await into('rules/match.mjs')
  const grammar = readJSON(localFile(world, 'grammar/base.json'))
  const parsed = new Map()
  const parse = text => {
    if (!parsed.has(text)) parsed.set(text, read(text, grammar))
    return parsed.get(text)
  }
  const matches = (pattern, text, bound) => {
    try { return match(pattern, parse(text), bound) } catch { return null }
  }
  let Game
  try { ({ Game } = await into('engine/game.mjs')) } catch {}
  let templates
  try { templates = new Map(readJSON(localFile(world, 'grammar/talk.json')).templates.map(row => [`p:${row.id}`, row.content])) } catch {}
  return { parse, matches, fill: (pattern, bound) => write(fill(pattern, bound)), Game, templates }
}

function stageBases(engine, file) {
  const bases = new Map()
  if (!file) return bases
  const { stages } = readJSON(file)
  for (const entry of stages.filter(row => row.status === '找到')) {
    const saved = readJSON(localFile(dirname(file), entry.file))
    const state = engine.restore(saved.snapshot)
    if (engine.view(state).stage !== entry.stage) throw new Error('阶段起点与清单不一致')
    bases.set(entry.stage, { state, forcedDice: Boolean(saved.forcedDice) })
  }
  return bases
}

function baseFor(rule, opened, bases, engine) {
  if (!bases.size) return opened
  const list = conditions(rule.if, true)
  for (const c of list) {
    const stage = /^stage\(story:main,\s*stage:([\w-]+)\)$/.exec(c?.fact)?.[1]
    if (stage) return bases.get(stage) ?? opened
  }
  const indices = list.filter(c => c?.compare === 'stage_index' && c.of === 'story:main' && compare[c.op])
  if (!indices.length) return opened
  const stage = engine.story.find(({ id }, index) => (bases.has(id) || id === opened.state.data.stage) &&
    indices.every(c => compare[c.op](index, c.to)))
  return bases.get(stage?.id) ?? opened
}

function placePlayer(engine, state, who) {
  const location = engine.locate(state, who)
  if (!location) throw new Error('基础局面里找不到人物所在地点')
  const moved = structuredClone(engine.walkMenu(state).state)
  moved.data.facts = moved.data.facts.filter(fact => !/^at\(player,/.test(fact))
  moved.data.facts.push(`at(player, ${location})`)
  const placed = engine.restore(moved)
  if (engine.view(placed).location !== location) throw new Error('玩家未到达人物所在地点')
  return placed
}

const term = (text, bound) => text?.startsWith('$') ? bound[text.slice(1)]?.id ?? bound[text.slice(1)]?.word : text
const factHits = (pattern, data, tools, bound) => data.facts.flatMap(text => {
  if (pattern.content.name && !text.trimStart().startsWith(pattern.content.name)) return []
  const hit = tools.matches(pattern, text, bound)
  return hit ? [[text, hit]] : []
})
const memoryMatch = (c, data, tools, bound) => {
  const pattern = tools.parse(c.remembers ?? c.not_remembers), by = term(c.by, bound)
  const field = pattern.kind === 'line' ? 'said' : 'saw'
  return entry => (!c.by || entry.by === by) && (!c.earlier || entry.step < data.step) &&
    tools.matches(pattern, entry[field], bound)
}

function holds(list, data, who, tools, bound) {
  for (const c of list ?? []) {
    if (c?.all) bound = holds(c.all, data, who, tools, bound)
    else if (c?.any) {
      let hit
      for (const item of c.any) { hit = holds([item], data, who, tools, bound); if (hit) break }
      bound = hit
    }
    else if (c?.not) { if (holds([c.not], data, who, tools, bound)) return null }
    else if (typeof c?.fact === 'string') {
      const pattern = tools.parse(c.fact), hit = factHits({ ...pattern, negated: false }, data, tools, bound)[0]?.[1]
      if (pattern.negated ? hit : !hit) return null
      if (hit) bound = hit
    } else if (typeof c?.compare === 'string') {
      const of = term(c.of ?? 'world', bound)
      if (!of || !compare[c.op]?.(data.numbers[`${c.compare}(${of})`] ?? 0, c.to)) return null
    } else if (typeof (c?.remembers ?? c?.not_remembers) === 'string') {
      const matches = memoryMatch(c, data, tools, bound)
      const hit = (data.memory[who] ?? []).findLast(matches)
      if (c.remembers !== undefined ? !hit : hit) return null
      if (hit) bound = matches(hit)
    } else return null
    if (!bound) return null
  }
  return bound
}

function arrange(rule, state, who, tools, assumptions, changed) {
  const snapshot = structuredClone(state)
  const data = snapshot.data
  let bound = { self: actor(who), speaker: actor(player) }
  const subject = rule.when?.saw && tools.parse(rule.when.saw).content?.subject
  if (subject?.kind === 'var' && subject.name !== 'self') bound[subject.name] = actor(player)
  const triggerBound = bound, numbers = new Map()
  const apply = (c, positive = true, protect = false) => {
    if (c?.not) return apply(c.not, !positive, protect)
    if (c?.any || c?.all) {
      const list = c.any ?? c.all
      if (Boolean(c.any) !== positive) {
        for (const item of list) apply(item, positive, protect)
        return
      }
      const existing = holds([c], data, who, tools, bound)
      if (Boolean(existing) === positive) { if (existing) bound = existing; return }
      if (positive) return apply(list[0], true, protect)
      const before = structuredClone(data), previousBound = bound, previousNumbers = new Map(numbers)
      const previousChanged = new Set(changed), noteCount = assumptions.length
      for (const item of list) {
        try {
          apply(item, false, true)
          if (!holds([c], data, who, tools, previousBound)) { bound = previousBound; return }
        } catch { /* Try the next conjunct. */ }
        Object.assign(data, structuredClone(before))
        bound = previousBound
        numbers.clear(); for (const [key, value] of previousNumbers) numbers.set(key, value)
        changed.clear(); for (const fact of previousChanged) changed.add(fact)
        assumptions.length = noteCount
      }
      throw new Error('不能在保留已布置条件时让取反条件成立')
    } else if (typeof c?.fact === 'string') {
      const pattern = tools.parse(c.fact)
      const wanted = positive !== Boolean(pattern.negated)
      const atom = { ...pattern, negated: false }
      const hits = factHits(atom, data, tools, bound)
      const subject = atom.content.terms?.[0]
      if (atom.content.name === 'at' && (subject?.id ?? bound[subject?.name]?.id) === who && wanted !== Boolean(hits.length)) {
        throw new Error(`不能为了满足 ${c.fact} 挪动规则所属的人物`)
      }
      if (wanted && hits.length) bound = hits[0][1]
      else if (wanted) {
        const fact = tools.fill(atom, bound)
        if (/\$|\?/.test(fact)) throw new Error(`条件变量对不上：${c.fact}`)
        data.facts = data.facts.filter(text => text !== `not ${fact}`)
        data.facts.push(fact)
        changed.add(fact)
        assumptions.push(`加上 ${fact}`)
      } else if (!wanted && hits.length) {
        let concrete
        try { concrete = tools.fill(atom, bound) } catch {}
        if (!concrete || /\?/.test(concrete)) return
        const removed = new Set(hits.map(([text]) => text))
        if (protect && [...removed].some(fact => changed.has(fact) && !state.data.facts.includes(fact))) {
          throw new Error('不能撤销刚布置的事实')
        }
        data.facts = data.facts.filter(text => !removed.has(text))
        for (const fact of removed) { changed.add(fact); assumptions.push(`去掉 ${fact}`) }
      }
    } else if (typeof c?.compare === 'string') {
      const of = term(c.of ?? 'world', bound), op = positive ? c.op : converse[c.op]
      if (!of || !compare[op] || !Number.isFinite(c.to)) throw new Error(`数值条件对不上：${JSON.stringify(c)}`)
      const key = `${c.compare}(${of})`, old = data.numbers[key] ?? 0
      const tests = [...(numbers.get(key) ?? []), { op, to: c.to }]
      numbers.set(key, tests)
      const edges = tests.flatMap(({ op, to }) => op === '!=' ? [to + 1, to - 1]
        : [to + ({ '>': 1, '<': -1 }[op] ?? 0)])
      const next = [old, ...edges].find(value => tests.every(test => compare[test.op](value, test.to)))
      if (next === undefined) throw new Error(`数值条件冲突：${key}`)
      if (old === next) return
      data.numbers[key] = next
      assumptions.push(`${key} 从 ${old} 改为 ${next}`)
    } else if (typeof (c?.remembers ?? c?.not_remembers) === 'string') {
      const raw = c.remembers ?? c.not_remembers, pattern = tools.parse(raw)
      const wanted = positive === (c.remembers !== undefined), by = term(c.by ?? '$speaker', bound)
      const field = pattern.kind === 'line' ? 'said' : 'saw'
      const memory = data.memory[who] ?? [], matches = memoryMatch(c, data, tools, bound)
      const found = memory.findLast(matches)
      if (wanted && found) bound = matches(found)
      else if (wanted) {
        const text = tools.fill(pattern, bound)
        data.memory[who] = [...memory, { step: data.step - 1, [field]: text, by, ...(field === 'said' && { to: who }) }]
          .sort((a, b) => a.step - b.step)
        assumptions.push(`补上一拍的记忆 ${text}`)
      } else if (found) {
        data.memory[who] = memory.filter(entry => !matches(entry))
        assumptions.push(`去掉相符的记忆 ${raw}`)
      }
    } else throw new Error(`不认识的条件：${JSON.stringify(c)}`)
  }
  for (const condition of rule.if ?? []) apply(condition)
  const time = [...numbers].filter(([key]) => ['hour(world)', 'day(world)'].includes(key))
  return { snapshot, bound, triggerBound, time }
}

function clockState(game, data, offset) {
  if (!game?.clockStep) return data
  const probe = { ...data, step: data.step + offset, facts: [...data.facts], numbers: { ...data.numbers } }
  game.clockStep(probe)
  return probe
}

function arrangeClock(snapshot, time, game, offset, assumptions) {
  const data = snapshot.data
  if (time.length && game?.clockStep) {
    const probe = { ...data, facts: [...data.facts], numbers: { ...data.numbers } }
    const day = data.numbers['day(world)'] ?? 1
    const from = time.some(([key]) => key === 'day(world)') ? Math.max(0, (day - 2) * 24) : Math.max(0, data.step - 1)
    let fallback, exact
    for (let step = from; step < from + 72; step++) {
      probe.step = step + offset
      game.clockStep(probe)
      if (!time.every(([key, tests]) => tests.every(({ op, to }) => compare[op](probe.numbers[key], to)))) continue
      fallback ??= step
      if (time.every(([key]) => probe.numbers[key] === data.numbers[key])) { exact = step; break }
    }
    probe.step = data.step + offset
    game.clockStep(probe)
    const step = time.every(([key, tests]) => tests.every(({ op, to }) => compare[op](probe.numbers[key], to)))
      ? data.step : exact ?? fallback
    if (step === undefined) throw new Error('找不到使时辰条件成立的时间')
    if (data.step !== step) assumptions.push(`将时间摆到第 ${step} 拍，使比较值在触发时成立`)
    data.step = step
    Object.assign(data, clockState(game, data, 0))
  }
}

function speechSlots(pattern, template, bound) {
  if (pattern.kind !== template.kind) return null
  const a = pattern.content, b = template.content
  if (a.kind === 'var') return new Map()
  if (pattern.negated !== template.negated || a.kind !== b.kind || a.name !== b.name) return null
  const terms = a.terms ? a.terms.map((term, index) => [term, b.terms?.[index]])
    : [[a.subject, b.subject], ...a.args.map(({ key, value }) => [value, b.args.find(arg => arg.key === key)?.value])]
  const slots = new Map()
  for (const [term, to] of terms) {
    if (!to) return null
    const source = term.kind === 'var' ? bound[term.name] : term
    const value = source?.id ?? source?.word
    if (!value || (term.kind === 'special' && value === '?')) continue
    if (to.kind === 'var' && /^slot\d+$/.test(to.name)) slots.set(Number(to.name.slice(4)) - 1, value)
    else if ((to.id ?? to.word) !== value) return null
  }
  return slots
}

function* speechPaths(engine, entry, who, tools, pattern, bound) {
  const { game } = tools
  const template = tools.templates?.get(entry.template.engineId)
  if (!game?.viewOf || !template) { yield* engine.talkFillings(entry, 12).paths; return }
  const shape = template.replaceAll('{s}', who).replaceAll('{p}', player).replace(/\{(\d+)\}/g, (_, index) => '$slot' + index)
  const slots = speechSlots(pattern, tools.parse(`{${pattern.type}: ${shape}}`), bound)
  if (!slots) return
  const view = game.viewOf(entry.typed.data, who)
  const queries = entry.queries ??= new Map()
  const query = draft => {
    const key = draft.join('\0')
    if (queries.has(key)) return queries.get(key)
    const args = { grammar: game.world.grammar, view, listener: who, draft }
    let result
    try { result = game.talkModule?.(args) } catch {}
    result ??= game.builtinTalk(args)
    if (queries.size < 128) queries.set(key, result)
    return result
  }
  let matches = 0
  function* visit(draft, path, index) {
    const menu = query(draft)
    if (menu.done) {
      if (tools.matches(pattern, menu.said, bound)) { matches++; yield path }
      return
    }
    if (index >= 12) return
    for (const word of menu.choices) {
      if (matches >= 12) break
      if (slots.has(index) && word.id !== `w${index}:${slots.get(index)}`) continue
      yield* visit([...draft, word.id], [...path, {
        id: JSON.stringify(['word', who, draft, word.id]), label: word.label, action: 'talk', target: who, actorKind: '人',
      }], index + 1)
    }
  }
  yield* visit([entry.path.at(-2).engineId, entry.template.engineId], entry.path, 0)
}

function* trigger(engine, rule, state, who, tools, bound, menuFor) {
  const when = rule.when ?? {}
  if (when.heard) {
    const pattern = tools.parse(when.heard)
    const menu = menuFor()
    // The kit's search opens all dialogue menus again per sentence. Share the menu and
    // use the game's own word choices when its templates are available.
    if (!tools.game?.viewOf || !tools.templates) {
      let precise = when.heard
      try { precise = tools.fill(pattern, bound) } catch {}
      let path
      try { [path] = engine.searchSpeech(menu.open.state, menu.open.path, [precise]) } catch {}
      if (path) { yield path; if (!/\$|\?/.test(precise)) return }
    }
    for (const entry of menu.entries ??= engine.talkMenu(menu.open.state, menu.open.path)) {
      if (entry.path.at(-2)?.engineId !== `t:${pattern.type}`) continue
      try { yield* speechPaths(engine, entry, who, tools, pattern, bound) } catch {}
    }
  } else if (when.saw) {
    const pattern = tools.parse(when.saw), event = pattern.content
    const term = value => value?.id ?? bound[value?.name]?.id
    if (term(event.subject) && term(event.subject) !== player) return
    const verb = event.name
    const target = term(event.args?.find(arg => ['on', 'to', 'from'].includes(arg.key))?.value)
    for (const path of branchActions(engine, state).found.values()) {
      const last = path.at(-1)
      if ((last.action === verb || (typeof last.event === 'string' && tools.matches(pattern, last.event, bound))) &&
          (!target || last.target === target || last.type === 'move')) yield path
    }
  } else if (Object.hasOwn(when, 'tick')) {
    const choice = engine.choices(state).choices.find(choice => choice.type === 'wait')
    if (choice) yield [choice]
  }
}

function* cachedPaths(cache, key, source) {
  if (!cache.has(key)) cache.set(key, { paths: [], iterator: source() })
  const entry = cache.get(key)
  yield* entry.paths
  while (entry.iterator) {
    const next = entry.iterator.next()
    if (next.done) { entry.iterator = null; break }
    entry.paths.push(next.value)
    yield next.value
  }
}

function guess(engine, rule, arranged, placed, who, tools) {
  const off = placed.state, { bound, triggerBound, time } = arranged
  const recognizable = (rule.then ?? []).some(effect => typeof effect.text === 'string' && effect.text.trim() || typeof effect.now === 'string')
  const tried = new Set(), prepared = new Map()
  const when = rule.when ?? {}, pattern = when.heard || when.saw ? tools.parse(when.heard ?? when.saw) : null
  const variables = [...new Set((when.heard ?? when.saw ?? '').match(/\$\w+/g) ?? [])]
  const keyForRule = JSON.stringify([when, variables.map(name => bound[name.slice(1)])])
  const candidates = cachedPaths(placed.paths, keyForRule, () => trigger(engine, rule, off, who, tools, bound,
    () => placed.menu ??= { open: engine.objectMenu(off, who) }))
  const stateFor = offset => {
    if (!prepared.has(offset)) {
      const snapshot = time.length ? structuredClone(arranged.snapshot) : arranged.snapshot, notes = []
      arrangeClock(snapshot, time, tools.game, offset, notes)
      prepared.set(offset, { state: equal(snapshot.data, off.data) ? off : engine.restore(snapshot), notes })
    }
    return prepared.get(offset)
  }
  const bindingFor = result => when.heard ? tools.matches(pattern, result.said, triggerBound)
    : when.saw ? result.turn.events?.map(event => tools.matches(pattern, event, triggerBound)).find(Boolean)
      : result.turn.tick && triggerBound
  const reactions = result => result.turn.reacted?.filter(effect => effect.id === rule.id && effect.owner === who) ?? []
  const sameTrigger = (a, b) => !when.heard || (a.said && a.said === b.said)
  const readback = (option, state, offState, result, original, category, reason, repeated = false, notes = []) => ({
    sides: [state, offState], repeated, notes, row: { category, option, spoken: result.said,
      on: result.text, off: original.text, onPrefixes: result.prefixes, offPrefixes: original.prefixes, reason },
  })
  const recognized = (option, state, offState, result, original, repeated, notes) => {
    if (reactions(original).length) return readback(option, state, offState, result, original,
      '本来就成立', '未改条件的一侧也执行了目标规则', repeated, notes)
    if (reactions(result).some(effect => effect.evident)) return readback(option, state, offState, result, original,
      '成对', undefined, repeated, notes)
  }
  let first, arrangementError
  for (const path of candidates) {
    const key = JSON.stringify(path.map(choice => choice.id))
    if (tried.has(key)) continue
    tried.add(key)
    const option = engine.actionSpec(path)
    let cached = placed.observed.get(key)
    if (!cached) {
      cached = {}
      try { cached.first = tools.run(off, option, who) } catch {}
      placed.observed.set(key, cached)
    }
    const original = cached.first
    if (!original) continue
    if (recognizable && reactions(original).length && bindingFor(original)) {
      return readback(option, off, off, original, original, '本来就成立', '未改条件的一侧也执行了目标规则')
    }
    let setup
    try { setup = stateFor(original.turn.tick === false ? 0 : 1) }
    catch (error) { arrangementError ??= error; continue }
    const { state: on, notes } = setup
    let result
    try { result = on === off ? original : tools.run(on, option, who) } catch { continue }
    if (!sameTrigger(result, original)) continue
    if (!result.turn.reacted || !original.turn.reacted) {
      if (result.said || result.advanced) return readback(option, on, off, result, original,
        '认不出', '检查工具未提供可归属的规则反应')
      continue
    }
    const binding = bindingFor(result)
    if (!binding) continue
    if (!recognizable) return readback(option, on, off, result, original, '认不出', '规则没有写死的台词或事实')
    const match = recognized(option, on, off, result, original, false, notes)
    if (match) return match
    const missed = readback(option, on, off, result, original, '被抢答', '首次没有目标规则的回应，第二次无法在两边重做同一触发',
      false, notes)
    first ??= missed
    try {
      const state = engine.walkMenu(result.state).state
      const offset = result.turn.tick ? 1 : 0
      if (!holds(rule.if, offset ? clockState(tools.game, state.data, offset) : state.data, who, tools, binding)) {
        missed.row.reason = '首次没有目标规则的回应，第二次触发前目标规则的条件已不成立'
        continue
      }
      if (!Object.hasOwn(cached, 'second')) {
        cached.second = null
        const state = engine.walkMenu(original.state).state
        cached.second = { state, result: tools.run(state, option, who) }
      }
      if (!cached.second) continue
      const second = cached.second
      const again = on === off ? second.result : tools.run(state, option, who)
      if (!again.turn.reacted || !second.result.turn.reacted || !bindingFor(again) ||
          !sameTrigger(again, result) || !sameTrigger(again, second.result)) continue
      const match = recognized(option, state, second.state, again, second.result, true, notes)
      if (match) return match
      first = readback(option, state, second.state, again, second.result, '被抢答', '两次触发均没有目标规则的回应', false, notes)
    } catch {}
  }
  return first ?? { row: arrangementError && prepared.size === 0 ? { category: '造不出', reason: errorText(arrangementError) }
    : { category: '触发不了', reason: '没有找到两边都能执行且与规则相符的触发' } }
}

function consequenceReport(marked, rows, reads) {
  const unread = [], unchanged = [], unmarked = new Map()
  const names = new Set(marked.map(entry => entry.fact))
  const reference = ({ id, who }) => ({ id, who })
  for (const entry of marked) {
    const readers = reads.get(entry.fact) ?? []
    if (!readers.length) unread.push(entry)
    else if (readers.every(row => row.category === '成对' && sameResponse(row))) {
      unchanged.push({ ...entry, cases: readers.map(reference) })
    }
  }
  for (const row of rows) {
    if (row.category !== '成对' || sameResponse(row)) continue
    const changes = new Set(row.changedFacts.flatMap(factRefs).filter(name => !names.has(name)))
    for (const fact of changes) {
      if (!unmarked.has(fact)) unmarked.set(fact, { fact, cases: [] })
      unmarked.get(fact).cases.push(reference(row))
    }
  }
  return { unread, unchanged, unmarked: [...unmarked.values()] }
}

export async function cases(world, out, stages) {
  const rows = [], reads = new Map(), warnings = []
  let rules, marked, markerStatus = '没有作者标记'
  try { rules = readRules(world) } catch (error) { warnings.push(`未生成案例 · 无法读取规则清单 · ${errorText(error)}`) }
  try {
    const list = readJSON(localFile(world, 'story/consequences.json'), undefined)
    if (list !== undefined) {
      if (!Array.isArray(list)) throw new Error('标记清单应当是数组')
      marked = list.filter(entry => typeof entry?.fact === 'string' && entry.fact.trim())
    }
  } catch (error) {
    markerStatus = '无法读取作者标记'
    warnings.push(`${markerStatus} · ${errorText(error)}`)
  }
  if (rules) {
    const engine = await openWorld(world), tools = await ruleTools(engine.root)
    const evidence = caseEvidence(engine, tools.Game)
    if (!evidence.attached) warnings.unshift(caseEvidenceWarning)
    Object.assign(tools, { game: evidence.game, run: evidence.run })
    const opened = { state: evidence.opened, forcedDice: false }, bases = stageBases(engine, evidence.attached ? stages : undefined)
    const placements = new Map()
    const place = (base, who) => {
      if (!placements.has(base)) placements.set(base, new Map())
      const placed = placements.get(base)
      if (!placed.has(who)) {
        const state = placePlayer(engine, base.state, who)
        placed.set(who, { state, name: engine.view(state).place, paths: new Map(), observed: new Map() })
      }
      return placed.get(who)
    }
    for (const rule of rules) {
      const base = baseFor(rule, opened, bases, engine)
      for (const owner of [].concat(rule.who)) {
        const who = evidence.attached && owner.startsWith('trait:') ? engine.people.find(person => {
          const traits = tools.game?.world.data.characters?.[person.id]?.traits ?? ['person']
          if (!traits.includes(owner.slice(6))) return false
          try { return engine.choices(engine.objectMenu(place(base, person.id).state, person.id).state).choices.some(c => c.opens === 'talk') }
          catch { return false }
        })?.id : owner
        const row = { id: rule.id, file: rule.file, who: who ?? owner, name: engine.name(who ?? owner),
          stage: base.state.data.stage, meaning: rule.meaning, assumptions: [], changedFacts: [], option: null, on: null, off: null }
        rows.push(row)
        for (const fact of new Set(conditions(rule.if).flatMap(c => typeof c?.fact === 'string' ? factRefs(c.fact) : []))) {
          if (!reads.has(fact)) reads.set(fact, [])
          reads.get(fact).push(row)
        }
        if (!evidence.attached) { Object.assign(row, { category: '认不出', reason: caseEvidenceWarning }); continue }
        let placed, arranged
        try {
          if (!who) throw new Error('没有符合性质且能交谈的人物')
          placed = place(base, who)
          const off = placed.state
          row.place = placed.name
          row.assumptions.push(`玩家位于${row.place}`)
          const changed = new Set()
          arranged = arrange(rule, off, who, tools, row.assumptions, changed)
          row.changedFacts = [...changed].filter(fact => off.data.facts.includes(fact) !== arranged.snapshot.data.facts.includes(fact))
        } catch (error) { Object.assign(row, { category: '造不出', reason: errorText(error) }); continue }
        let found
        try {
          found = guess(engine, rule, arranged, placed, who, tools)
          Object.assign(row, found.row)
          row.assumptions.push(...(found.notes ?? []))
        }
        catch (error) { Object.assign(row, { category: '触发不了', reason: errorText(error) }) }
        if (found?.repeated) row.assumptions.push('同一个触发先做过一次')
        if (row.category === '成对') {
          row.snapshot = `snapshots/case-${rows.length}.json`
          row.offSnapshot = `snapshots/case-${rows.length}-off.json`
          for (const [index, file] of [row.snapshot, row.offSnapshot].entries()) {
            const snapshot = found.sides[index], { stage, seed, place } = engine.view(snapshot)
            if (index === 0) row.place = place
            writeJSON(localFile(out, file), { world: engine.root, stage,
              seed, forcedDice: base.forcedDice, snapshot, steps: [] })
          }
        } else if (row.category === '本来就成立') {
          delete row.option
          delete row.spoken
          delete row.on
          delete row.off
          delete row.onPrefixes
          delete row.offPrefixes
        }
      }
    }
  }
  const report = marked ? consequenceReport(marked, rows, reads) : markerStatus
  const counts = list => categories.map(category => `${category} ${list.filter(row => row.category === category).length}`).join(' · ')
  const lines = [...warnings, `全部 ${rows.length} · ${counts(rows)}`,
    ...[...Map.groupBy(rows, row => row.who)].map(([id, list]) => `${list[0].name} (${id}) · ${counts(list)}`),
    marked ? `作者标记对照 · 没有读处 ${report.unread.length} · 两边没差别 ${report.unchanged.length} · 没标但有差别 ${report.unmarked.length}` : markerStatus]
  writeJSON(localFile(out, 'consequences.json'), report)
  writeText(localFile(out, 'cases.txt'), lines.join('\n') + '\n')
  writeJSON(localFile(out, 'cases.json'), rows)
  return lines[0]
}

await cli(import.meta.url, async argv => {
  const usage = 'cases.mjs --world <游戏目录> --out <目录> [--stages <stages.json>]'
  const args = argsFor(argv, { world: 1, out: 1, stages: 1 }, 0, 0, usage)
  const world = requireOption(args.world, 'world', usage)
  const out = outputDirectory(requireOption(args.out, 'out', usage), [world])
  console.log(await withLock(out, '.cases.lock', () => cases(world, out, args.stages)))
})
