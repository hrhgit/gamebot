import { applyEffects, effectWrite, testCondition } from '../content/model.mjs'
import { format, formatContent, parse, parseContent } from '../grammar/parse.mjs'
import { check, makeDice, odds } from '../numbers/dice.mjs'
import { choose as chooseRule } from '../rules/match.mjs'

const player = 'player'
const own = (row, key) => Object.hasOwn(row, key)
const visible = (row, state, custom) => testCondition(row.shown_when, state.view, custom)
const term = value => value.id ?? value.word
const at = (world, state, id) => {
  const holder = state.view.holders[id]
  return holder === player ? state.view.places.player : holder ? undefined
    : world.places.has(id) ? id : state.view.places[id]
}

function effectValue(view, key) {
  if (key === 'stage' || key === 'ending') return view[key]
  const colon = key.indexOf(':')
  const kind = key.slice(0, colon)
  const id = key.slice(colon + 1)
  const field = { fact: 'facts', name: 'knownNames', thing: 'knownThings', number: 'numbers', holder: 'holders', place: 'places' }[kind]
  const values = view[field]
  return Array.isArray(values) ? values.includes(id) : own(values, id) ? values[id] : undefined
}

function feedback() {
  return { text: [], changes: [], direct: [], replies: [], voices: [], contentIds: [] }
}

function apply(world, state, effects, log, direct = false) {
  for (const effect of effects ?? []) {
    const key = effectWrite(effect)
    const before = effectValue(state.view, key)
    if (key === 'stage' && world.stageOrder.get(effect.stage) < world.stageOrder.get(before)) continue
    applyEffects([effect], state.view)
    const after = effectValue(state.view, key)
    if (after === before || !log) continue
    log.changes.push(key + ' = ' + (after === undefined ? 'null' : JSON.stringify(after)))
    if (direct) log.direct.push(effect)
  }
}

function localObjects(world, state, custom) {
  const place = state.view.places.player
  const area = world.places.get(place)?.area
  const places = [...world.places.values()].filter(row => row.area === area && visible(row, state, custom))
  const reachable = new Set(places.map(row => row.id))
  reachable.add(place)
  const entities = [...world.entities.values()].filter(row => reachable.has(at(world, state, row.id)) && visible(row, state, custom))
  return [...places, ...entities]
}

function discover(world, state, custom, log, direct) {
  const playerPlace = state.view.places.player
  if (playerPlace === undefined) return
  const ids = new Set([playerPlace, ...localObjects(world, state, custom).map(row => row.id)])
  for (const [id, holder] of Object.entries(state.view.holders)) if (holder === player) ids.add(id)
  apply(world, state, [...ids].map(learn => ({ learn, kind: 'name' })), log, direct)
}

function checksFor(world, state, row, custom) {
  const spec = row.check
  if (!spec) return undefined
  const params = {
    value: state.view.numbers[spec.attribute + '(' + (spec.of ?? player) + ')'] ?? 0,
    difficulty: spec.difficulty,
    bonus: (spec.bonus ?? []).reduce((sum, bonus) => sum + (testCondition(bonus.when, state.view, custom) ? bonus.add : 0), 0),
  }
  const chances = odds(params, world.numbers)
  const results = Object.entries(chances).filter(([, chance]) => chance > 0).map(([id]) => {
    const label = row.outcomes?.[id]?.label
    if (!label) throw new Error(row.id + ' 没有为判定结果 ' + id + ' 写标签和后果')
    return { id, label }
  })
  return { params, results }
}

function namedOption(world, state, row) {
  const ids = new Set(row.names ?? [])
  const terms = new Set(row.said?.match(/[a-z_][a-z0-9_]*:[a-z_][a-z0-9_]*/g))
  for (const { id, label } of world.manifest.names) {
    if (row.label.includes(label) || terms.has(id)) ids.add(id)
  }
  return [...ids].every(id => state.view.knownNames.includes(id))
}

function walkableWays(world, state, custom, from) {
  return world.ways.filter(way => way.how === 'walk' && way.from === from && visible(way, state, custom)
    && visible(world.places.get(way.to), state, custom) && testCondition(way.needs, state.view, custom))
}

export function getChoices(world, state, custom) {
  if (state.view.ending) return []
  const menu = state.menus.at(-1)
  const item = (id, label, kind, row) => {
    const check = row && checksFor(world, state, row, custom)
    return { choice: { id, label, kind, ...(check && { outcomes: check.results }) }, row, check }
  }
  if (menu) {
    const picks = world.menuById.get(menu).options.filter(row => visible(row, state, custom) && namedOption(world, state, row))
      .map(row => {
        if (!testCondition(row.needs, state.view, custom)) return {
          choice: { id: row.id, label: row.label, kind: 'pick', disabled: true, reason: row.reason ?? '条件还未满足。' }, row,
        }
        return item(row.id, row.label, 'pick', row)
      })
    return [...picks, item('back', '取消', 'cancel')]
  }
  const place = state.view.places.player
  const local = localObjects(world, state, custom).flatMap(row => {
    const to = at(world, state, row.id)
    const person = row.id.startsWith('char:')
    if (to === place) {
      const label = row.openLabel ?? (person ? '和' + row.name + '打交道' : '查看' + row.name)
      return row.menu ? [item('open:' + row.id, label, 'open', row)] : []
    }
    const label = row.goLabel ?? (person ? '去找' + row.name : world.places.has(row.id) ? '去' + row.name : '走到' + row.name + '跟前')
    const entry = item('go:' + row.id, label, 'go', { ...row, to, length: 1 })
    if (row.goLabel != null) entry.choice.customLabel = true
    return [entry]
  })
  const paths = walkableWays(world, state, custom, place)
    .map(way => item(way.id ?? 'go:' + way.to, way.label ?? '去' + world.places.get(way.to).name, 'go', way))
  const choices = [...local, ...paths]
  if (new Set(choices.map(row => row.choice.id)).size !== choices.length) throw new Error('当前去处或菜单入口编号重复')
  return choices
}

function recoveryPlace(world, state, custom, origin) {
  const pending = [{ id: origin, distance: 0 }]
  const visited = new Set()
  while (pending.length) {
    pending.sort((a, b) => a.distance - b.distance)
    const { id, distance } = pending.shift()
    if (visited.has(id)) continue
    visited.add(id)
    const place = world.places.get(id)
    // Evaluate presence at this point along the route, without applying any travel effects.
    const here = { ...state, view: { ...state.view, places: { ...state.view.places, player: id } } }
    if (place.recovery && (id === origin || place.recovery.local !== true) && visible(place, here, custom)) return place
    for (const next of world.places.values()) {
      if (next.area === place.area && !visited.has(next.id) && visible(next, here, custom)) {
        pending.push({ id: next.id, distance: distance + 1 })
      }
    }
    for (const way of walkableWays(world, here, custom, id)) {
      if (!way.check && !visited.has(way.to)) pending.push({ id: way.to, distance: distance + (way.length ?? 1) })
    }
  }
  return world.places.get(origin)
}

function recoverPlayer(world, state, custom, log) {
  const { numbers, places, ending } = state.view
  if (ending || !(numbers['health(player)'] <= 0)) return
  const place = recoveryPlace(world, state, custom, places.player)
  const restored = Math.max(1, Math.floor(world.numbers.resources.health.max / 2))
  const lostCoin = numbers['coins(player)'] >= 1
  apply(world, state, [
    { move: player, to: place.id },
    { set: 'health', of: player, to: restored },
    { add: 'collapse', of: player, by: 1 },
    ...(lostCoin ? [{ add: 'coins', of: player, by: -1 }] : []),
  ], log)
  close(state)
  discover(world, state, custom, log, false)
  log.text.push(place.recovery?.text ?? '你眼前一黑。再睁眼时，你在' + place.name + '，手脚还使不上劲。')
  log.text.push('生命恢复到 ' + restored + ' 点。' + (lostCoin ? '你少了一枚铜板。' : ''))
}

function occupants(world, state, place) {
  if (place === undefined) return []
  return [...world.entities.keys()].filter(id => id.startsWith('char:') && state.view.places[id] === place)
}

function remember(state, characters, entry, log) {
  for (const id of new Set(characters)) {
    const history = state.view.memory[id] ??= []
    history.push({ step: state.time, ...entry })
    log.changes.push('memory:' + id + ' = ' + JSON.stringify(entry))
  }
}

function speech(world, state, by, to, sentence, text, log, reply = false, opening = false) {
  const parsed = parse(sentence, world.grammar, { speaker: by, listener: to || undefined })
  const line = format(parsed)
  const place = state.view.places[by]
  remember(state, occupants(world, state, place), { said: line, by, to: to || null }, log)
  const heard = by !== player && (opening || place !== undefined && place === state.view.places.player)
  if (!heard) return line
  const known = state.view.knownNames.includes(by)
  const name = known ? world.entities.get(by)?.name : '来人'
  const lines = reply && to === player ? log.replies : log.voices
  lines.push({ by, name: name ?? '来人', sentence: line, ...(text && { text }) })
  return line
}

function action(world, state, event, log, witnesses) {
  const parsed = parseContent(event, world.grammar)
  if (parsed.negated || parsed.content.kind !== 'event') throw new Error('行为必须写成 谁: 做什么(...)')
  const actor = term(parsed.content.subject)
  const line = formatContent(parsed)
  const people = witnesses ?? occupants(world, state, state.view.places[actor])
  remember(state, actor === player ? people : [...people, actor], { saw: line }, log)
  state.history.push({ step: state.time, event: line })
  return line
}

function reactions(world, state, effects, by, log, direct, reply) {
  for (const effect of effects ?? []) {
    if (effect.say !== undefined) {
      speech(world, state, by, effect.to, effect.say, effect.text, log, reply)
      apply(world, state, effect.changes, log, direct)
    } else if (effect.do !== undefined) {
      action(world, state, effect.do, log)
      if (effect.text && state.view.places.player !== undefined && at(world, state, by) === state.view.places.player) log.text.push(effect.text)
      apply(world, state, effect.changes, log, direct)
    } else if (effect.lead !== undefined) {
      const to = effect.to || player
      const person = state.view.memory[by] ?? []
      const leads = world.stages.get(state.view.stage)?.leads ?? []
      for (const row of leads) {
        const sentence = typeof row === 'string' ? row : row.line ?? row.sentence
        if (row.who && row.who !== by && !world.traits[by]?.some(trait => row.who === 'trait:' + trait)) continue
        const line = format(parse(sentence, world.grammar, { speaker: by, listener: to }))
        if (person.some(entry => entry.said === line && entry.to === to)) continue
        speech(world, state, by, to, line, row.text ?? effect.text, log, reply)
        apply(world, state, effect.changes, log, direct)
        break
      }
    } else apply(world, state, [effect], log, direct)
  }
}

function scheduled(world, state, custom, log) {
  for (const event of world.manifest.events) {
    if (state.time < event.at) continue
    const recurring = event.every !== undefined
    if (recurring ? (state.time - event.at) % event.every !== 0 : state.fired.includes(event.id)) continue
    const rule = { ...event, who: event.character, when: { tick: true } }
    const ready = chooseRule([rule], { kind: 'tick', self: event.character }, ruleWorld(world, state, custom), world.grammar)
    if (!ready) continue
    if (!recurring) state.fired.push(event.id)
    log.contentIds.push(event.id)
    const place = at(world, state, event.character)
    reactions(world, state, ready.then, event.character, log, false, false)
    const playerPlace = state.view.places.player
    if (!event.text || playerPlace === undefined) continue
    const canSee = event.text_at !== undefined ? playerPlace === event.text_at
      : playerPlace === place || playerPlace === at(world, state, event.character)
    if (canSee) log.text.push(event.text)
  }
}

function ruleWorld(world, state, custom) {
  const { view } = state
  return { ...view, traits: world.traits, customConditions: custom, facts: [
    ...view.facts,
    ...Object.entries(view.places).map(([id, place]) => 'at(' + id + ',' + place + ')'),
    ...Object.entries(view.holders).filter(([, holder]) => holder != null).map(([id, holder]) => 'holder(' + id + ',' + holder + ')'),
    'stage(story:main,stage:' + view.stage + ')',
  ] }
}

function ruleReaction(world, state, trigger, custom, log) {
  const result = chooseRule(world.manifest.rules, trigger, ruleWorld(world, state, custom), world.grammar)
  if (!result) return false
  const direct = trigger.kind !== 'tick'
  log.contentIds.push(result.id)
  reactions(world, state, result.then, trigger.self, log, direct, trigger.kind === 'heard')
  return true
}

function advance(world, state, custom, log, actionData, length) {
  for (let elapsed = 0; elapsed < length; elapsed++) {
    state.time++
    const responded = new Set()
    if (elapsed === length - 1) {
      const { row, result, event, said, to, witnesses, walk, origin } = actionData
      if (walk && state.view.places.player === undefined) state.view.places.player = origin
      apply(world, state, row.changes, log, true)
      apply(world, state, result?.changes, log, true)
      if (actionData.destination) apply(world, state, [{ move: player, to: actionData.destination }], log, true)
      discover(world, state, custom, log, true)
      const people = walk ? occupants(world, state, state.view.places.player) : witnesses
      const observed = action(world, state, event, log, people)
      let line
      if (said) {
        // Speech belongs to the place where the menu action started.
        line = parse(said, world.grammar, { speaker: player, listener: to })
        log.said = format(line)
        log.saidText = result?.saidText ?? row.saidText ?? row.label
        state.history.push({ step: state.time, said: log.said, by: player, to })
        remember(state, people, { said: log.said, by: player, to }, log)
      }
      if (line && people.includes(to) && ruleReaction(world, state, { kind: 'heard', self: to, by: player, line: log.said }, custom, log)) responded.add(to)
      for (const self of people) if (!responded.has(self) && ruleReaction(world, state, { kind: 'saw', self, event: observed }, custom, log)) responded.add(self)
    }
    scheduled(world, state, custom, log)
    for (const self of world.entities.keys()) {
      if (self.startsWith('char:') && state.view.places[self] && !responded.has(self)) {
        ruleReaction(world, state, { kind: 'tick', self }, custom, log)
      }
    }
    discover(world, state, custom, log, false)
    if (state.view.ending) break
  }
}

export function start(world, seed, custom) {
  const state = { view: structuredClone(world.view), menus: [], target: null, time: 0, fired: [], history: [], rng: makeDice(seed).state }
  const log = feedback()
  apply(world, state, (world.world.initial?.facts ?? []).map(now => ({ now })))
  discover(world, state, custom)
  const opening = world.world.opening ?? {}
  if (opening.text) log.text.push(opening.text)
  for (const row of opening.voices ?? []) speech(world, state, row.by, row.to ?? player, row.sentence, row.text, log, false, true)
  scheduled(world, state, custom, log)
  recoverPlayer(world, state, custom, log)
  discover(world, state, custom)
  return { state, log }
}

const codeError = (error, code) => ({ error, code })
const close = state => { state.menus = []; state.target = null }

export function play(world, before, entry, request, custom) {
  const { choice, row, check: roll } = entry
  if (own(request, 'outcome') && !roll) return codeError('这个选项不支持指定结果', 'outcome_unsupported')
  if (own(request, 'outcome') && !roll.results.some(result => result.id === request.outcome)) {
    return codeError('没有这个判定结果', 'unknown_outcome')
  }
  if (choice.disabled) return { error: choice.reason }
  const log = feedback()
  if (choice.kind === 'cancel') {
    const menus = before.menus.slice(0, -1)
    return { state: { ...before, menus, target: menus.length ? before.target : null }, log, step: false }
  }
  if (choice.kind === 'open' || choice.kind === 'pick' && row.menu) {
    const menus = [...before.menus, row.menu]
    const target = choice.kind === 'open' ? row.id : before.target
    return { state: { ...before, menus, target }, log, step: false }
  }

  const state = structuredClone(before)
  let outcome, result
  if (roll) {
    const dice = makeDice(state.rng)
    const natural = check(roll.params, dice, world.numbers)
    outcome = request.outcome ?? natural.outcome
    state.rng = dice.state
    result = row.outcomes[outcome]
  }
  const walk = choice.kind === 'go'
  const routeMove = walk ? [...(row.changes ?? []), ...(result?.changes ?? [])].findLast(effect => effect.move === player) : undefined
  const destination = walk && !routeMove && (outcome === undefined || outcome === 'success') ? row.to : undefined
  const said = result?.said ?? row.said
  const to = result?.to ?? row.to ?? state.target
  const defaultVerb = /^[a-z_][a-z_0-9]*$/.test(row.id ?? '') ? row.id : 'act'
  const event = (result?.event ?? row.event ?? (walk ? 'player: travel(to=' + row.to + (outcome ? ', result=outcome:' + outcome : '') + ')' : 'player: ' + defaultVerb + '(on=' + state.target + ')'))
    .replaceAll('$actor', player).replaceAll('$target', state.target ?? destination ?? player)
    .replaceAll('$outcome', 'outcome:' + (outcome ?? 'success'))
  const arrival = routeMove?.to ?? destination
  const text = result?.text ?? row.text ?? (walk
    ? arrival ? '你到了' + world.places.get(arrival).name + '。' : '你没能走过去。'
    : said ? '' : row.label + '。')
  if (text) log.text.push(text)
  const length = walk ? row.length ?? 1 : 1
  const origin = state.view.places.player
  const witnesses = occupants(world, state, origin)
  if (length > 1) delete state.view.places.player
  advance(world, state, custom, log, { row, result, event, said, to, destination, witnesses, walk, origin }, length)
  if (state.view.places.player === undefined) state.view.places.player = origin
  recoverPlayer(world, state, custom, log)

  const menuAfter = result?.menuAfter ?? row.menuAfter
  if (menuAfter === 'back') state.menus.pop()
  if (menuAfter === 'close' || !state.menus.length || state.view.ending || at(world, state, state.target) !== state.view.places.player
      || !visible(world.entities.get(state.target) ?? world.places.get(state.target), state, custom)) close(state)
  return { state, log, step: true, outcome }
}
