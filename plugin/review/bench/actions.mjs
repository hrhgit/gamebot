// 审查台的反馈归组、格式和派发身份。
import { isDeepStrictEqual as equal } from 'node:util'

export const execute = (engine, ...args) => engine.execute(...args)
export const alternatives = (engine, ...args) => engine.alternatives(...args)
export const repeatComparable = (engine, ...args) => engine.repeatComparable(...args)
export const resultRecord = (engine, ...args) => engine.resultRecord(...args)

const inventory = view => Object.fromEntries(view.inventory.map(item => [item.id, item.count]))

const compact = value => value == null ? '无' : typeof value === 'object' ? JSON.stringify(value) : String(value)

export function diffText(engine, diff) {
  const lines = []
  const push = (key, label, format = compact) => {
    if (diff[key]) lines.push(`${label} ${diff[key].map(format).join(' → ')}`)
  }
  push('location', '位置', engine.name)
  push('health', '生命')
  if (diff.attributes) for (const label of Object.keys(diff.attributes[0])) {
    const [a, b] = diff.attributes.map(stats => stats[label])
    if (a !== b) lines.push(`${label} ${a} → ${b}`)
  }
  if (diff.inventory) for (const [id, counts] of Object.entries(diff.inventory)) {
    lines.push(`${engine.name(id)} ×${counts.join(' → ×')}`)
  }
  if (diff.time) lines.push(`时间 +${diff.time[1] - diff.time[0]} 拍`)
  push('stage', '阶段', engine.stageName)
  push('ending', '结局', value => value?.text ?? engine.endingName(value?.id ?? value))
  if (diff.fainted) lines.push('昏倒过')
  if (diff.memory) {
    const actors = Object.keys(diff.memory)
    lines.push(`记忆变化 ${actors.length} 人，${actors.slice(0, 4).map(engine.name).join('、')}${actors.length > 4 ? '…' : ''}`)
  }
  for (const [key, label] of [['added', '新增事实'], ['removed', '消失事实']]) {
    const facts = diff.facts?.[key] ?? []
    if (facts.length) lines.push(`${label} ${facts.length} 条，${facts.slice(0, 4).map(engine.factText).join('、')}${facts.length > 4 ? '…' : ''}`)
  }
  return lines.join('；') || '状态无变化'
}

export function groupResults(rows) {
  const groups = new Map()
  for (const row of rows) {
    const key = JSON.stringify([row.record?.prefixes ?? [], row.result?.reply ?? row.record?.text, row.record?.diff, row.record?.menu])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  return [...groups.values()]
}

export function makeRow(engine, state, spec, option) {
  const { result } = option
  if (!result) return { ...option, spec }
  const record = resultRecord(engine, state, result)
  const original = engine.choices(state)
  const menuChanged = original.mode !== record.menu.mode || original.slot !== record.menu.slot || original.slotIndex !== record.menu.slotIndex ||
    !equal(original.choices.map(({ id, label }) => ({ id, label })), record.menu.choices)
  const empty = Object.keys(record.diff).length === 1 && record.diff.time &&
    !record.text.trim() && !record.prefixes.some(text => text.trim()) && !menuChanged
  return { ...option, record, spec, menuChanged, empty: Boolean(empty) }
}

export function branchEffect(diff) {
  const clean = facts => (facts ?? []).filter(fact => !fact.startsWith('at(char:')).sort()
  return [diff.stage?.[1] ?? null, diff.ending?.[1] ?? null, diff.location?.[1] ?? null,
    clean(diff.facts?.added), clean(diff.facts?.removed), diff.inventory ?? null,
    diff.health ? Math.sign(diff.health[1] - diff.health[0]) : 0]
}

export const isFork = fork => ['stage', 'place', 'options'].includes(fork)

export function branchActions(engine, state) {
  const view = engine.view(state)
  const found = new Map()
  const add = paths => {
    for (const path of paths) {
      const last = path.at(-1)
      if (!found.has(last.id) && !['open', 'hold', 'cancel'].includes(last.type) &&
          !path.some(choice => choice.kind === 'word' || choice.opens === 'talk')) found.set(last.id, path)
    }
  }
  let menu = engine.choices(state)
  const back = []
  while (menu.mode !== 'walk') {
    for (const choice of menu.choices) {
      try { add(engine.actionPaths(state, back, [choice])) } catch {}
    }
    const cancel = menu.choices.find(choice => choice.type === 'cancel')
    if (!cancel || back.length >= 20) return { view, found }
    try {
      state = engine.choose(state, cancel).state
      menu = engine.choices(state)
    } catch { return { view, found } }
    back.push(cancel)
  }
  for (const choice of menu.choices) add([[...back, choice]])
  for (const { id } of [...view.people, ...view.items, ...view.inventory]) {
    try {
      const object = engine.objectMenu(state, id)
      add(engine.actionPaths(object.state, [...back, ...object.path]))
    } catch {}
  }
  return { view, found }
}

export function compareBranches(chosen, other, chosenId) {
  const a = chosen.view, b = other.view
  if (a.stage !== b.stage || !equal(a.ending, b.ending)) return { fork: 'stage' }
  if (a.location !== b.location) return { fork: 'place' }
  if (chosen.found.size !== other.found.size || [...chosen.found.keys()].some(id => !other.found.has(id))) {
    return { fork: other.found.has(chosenId) ? 'retry' : 'options' }
  }
  const factsOf = view => new Set(view.facts.filter(fact => !fact.startsWith('at(char:')))
  const original = factsOf(a), alternate = factsOf(b)
  const added = [...alternate].filter(fact => !original.has(fact)).sort()
  const removed = [...original].filter(fact => !alternate.has(fact)).sort()
  if (added.length || removed.length) return { fork: 'facts', facts: { added, removed } }
  if (a.health !== b.health || !equal(inventory(a), inventory(b)) || !equal(a.attributes, b.attributes)) return { fork: 'cost' }
  return { fork: 'same' }
}

export function diceBranches(engine, state, result) {
  const selected = result.selectedRoll ?? result.rolls.find(roll => roll.player && roll.forced)
  const roll = selected ? result.rolls.find(roll => engine.sameRoll(roll, selected)) : result.rolls.find(roll => roll.player)
  const option = result.option
  const variants = !roll || roll.inferred ? [] : ['failure', 'success', 'partial'].flatMap(want => {
    if (want === roll.outcome) return []
    try {
      if (!engine.probability(roll)[want]) return []
      const alternate = execute(engine, state, option, { want, rollAt: roll })
      return [{ option, want, rollAt: roll, result: alternate, kind: 'dice' }]
    } catch { return [] }
  })
  return { roll, variants }
}

export function closedBranches(engine, state, before, chosen, chosenId) {
  if (before.view.location !== chosen.view.location) return []
  const view = chosen.view
  const here = new Set([view.location, 'player', ...[...view.people, ...view.items, ...view.inventory].map(entry => entry.id)])
  return [...before.found].flatMap(([id, path]) => {
    const last = path.at(-1)
    const strategy = path.some(choice => choice.type === 's') ||
      (last.type === 'pick' && last.target === before.view.encounterTarget?.id)
    if (id === chosenId || chosen.found.has(id) || !(here.has(last.target) || strategy)) return []
    try {
      const option = engine.actionSpec(path)
      return [{ option, result: execute(engine, state, option), kind: 'closed' }]
    } catch { return [] }
  })
}

export function branchEcho(engine, chosen, other, chosenState, otherState, actual) {
  const comparable = result => !result.unverifiedDice && result.rolls.every(roll => !roll.inferred)
  const echo = new Set()
  for (const [id, path] of chosen.found) {
    if (path.at(-1).type === 'move') continue
    if (!actual.has(id)) {
      actual.set(id, undefined)
      const option = engine.actionSpec(path)
      actual.set(id, { option, result: execute(engine, chosenState, option) })
    }
    const probe = actual.get(id)
    if (!probe) return undefined
    const { option, result: a } = probe
    const b = execute(engine, otherState, engine.actionSpec(other.found.get(id)))
    if (comparable(a) && comparable(b) && equal(a.rolls.map(roll => roll.outcome), b.rolls.map(roll => roll.outcome)) &&
        !equal([a.prefixes, a.text], [b.prefixes, b.text])) echo.add(option.label)
  }
  return [...echo]
}

export function situation(engine, state) {
  const view = engine.view(state)
  const menu = engine.choices(state)
  const memory = Object.entries(view.memory).sort(([a], [b]) => a.localeCompare(b))
    .map(([actor, notes]) => [actor, notes.map(({ step, ...note }) => note)])
  return JSON.stringify([engine.revision, view.stage, view.ending, view.location, inventory(view), memory,
    view.attributes, view.known, view.met, view.fainted, view.health, [...new Set(view.facts)].sort(),
    menu.mode, menu.slot ?? null, menu.choices.map(choice => choice.id).sort()])
}
