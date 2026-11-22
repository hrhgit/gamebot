// 按稳定标识执行选项，并描述同一起点上的可见结果。
import { isDeepStrictEqual as equal } from 'node:util'
import { outcomes, sameRoll } from './adapter.mjs'

export function actionSpec(path) {
  const last = path.at(-1)
  const significant = path.filter(choice => !['open', 'hold', 'cancel'].includes(choice.type))
  return {
    identity: 2,
    path: path.map(({ id, label }) => ({ id, label })),
    label: significant.length ? significant.map(choice => choice.label).join(' / ') : last.label,
    action: last.action, target: last.target, targetName: last.targetName, person: last.actorKind === '人',
  }
}

function findChoice(engine, state, option, pathIndex, step) {
  const requested = option.path[pathIndex]
  const menu = engine.choices(state).choices
  const matches = menu.filter(item => item.id === requested.id)
  const choice = matches.length === 1 ? matches[0] : !option.identity
    ? engine.legacyChoice(menu, requested, option, pathIndex === option.path.length - 1) : undefined
  if (choice) return choice
  const where = step === undefined ? '这一步' : `第 ${step} 步`
  throw new Error(`${where}对不上，原来选「${requested.label}」，当前选项${menu.length
    ? `有 ${menu.length} 项 ${menu.slice(0, 8).map(item => `「${item.label}」`).join('、')}${menu.length > 8 ? '等' : ''}`
    : '为空'}，请检查游戏版本或先看当前这一屏`)
}

function runPath(engine, initial, spec, { step, patches = [], legacyDice } = {}) {
  let state = initial
  const prefixes = []
  const rolls = []
  const locations = new Set()
  const seen = new Set()
  let voice = false
  let unknownVoice = false
  let completed = false
  let faintedNow = false
  let result
  for (let pathIndex = 0; pathIndex < spec.path.length; pathIndex++) {
    const choice = findChoice(engine, state, spec, pathIndex, step)
    const final = pathIndex === spec.path.length - 1
    result = engine.choose(state, choice, {
      patches: patches.filter(roll => roll.pathIndex === pathIndex).map(({ pathIndex: _, ...roll }) => roll),
      legacyDice: final ? legacyDice : undefined,
    })
    state = result.state
    rolls.push(...result.rolls.map(roll => ({ ...roll, pathIndex })))
    voice ||= result.voice
    unknownVoice ||= result.unknownVoice
    completed ||= result.completed
    faintedNow ||= result.faintedNow
    result.locations.forEach(location => locations.add(location))
    result.seen.forEach(person => seen.add(person))
    if (!final && result.text) prefixes.push(result.text)
  }
  return { ...result, prefixes, voice, unknownVoice, rolls, completed, faintedNow, locations: [...locations], seen: [...seen],
    forced: legacyDice !== undefined || rolls.some(roll => roll.forced),
    unmatchedPatches: patches.filter(patch => !rolls.some(roll => roll.forced && sameRoll(roll, patch))) }
}

export function execute(engine, state, spec, { want, rollAt, recorded, step } = {}) {
  if (recorded) {
    const rolls = recorded.rolls ?? []
    if (recorded.forced && rolls.length > 1 && rolls[0].pathIndex === undefined) {
      throw new Error('旧记录的多次判定缺少对应步骤，请在当前版本重新记录')
    }
    return runPath(engine, state, spec, { step,
      patches: rolls.filter(roll => roll.forced && roll.pathIndex !== undefined),
      legacyDice: recorded.forced && rolls[0]?.pathIndex === undefined ? rolls[0]?.dice : undefined,
    })
  }
  const natural = runPath(engine, state, spec, { step })
  if (!want) return natural
  const roll = natural.rolls.find(candidate => candidate.player && (!rollAt || sameRoll(candidate, rollAt)))
  if (!roll) throw new Error('没有这个可指定的玩家判定，请先看当前选项或去掉 --want')
  if (roll.inferred) throw new Error('引擎未提供可核对的判定分档，请去掉 --want 用自然掷骰')
  return forced(engine, state, spec, roll, want)
}

function forced(engine, state, spec, roll, want) {
  const probabilities = engine.probability(roll)
  if (!probabilities[want]) throw new Error(`这次判定不可能「${outcomes[want]}」，请改选有概率的结果`)
  const dice = engine.force(roll, want)
  const result = runPath(engine, state, spec, { patches: [{ ...roll, dice }] })
  if (!result.rolls.some(item => sameRoll(item, roll) && item.forced && item.outcome === want)) {
    throw new Error('指定结果和实际判定对不上，请检查引擎适配')
  }
  return { ...result, selectedRoll: roll }
}

export function alternatives(engine, state, spec) {
  const natural = runPath(engine, state, spec)
  const players = natural.rolls.filter(roll => roll.player && !roll.inferred)
  if (!players.length) return [{ result: natural }]
  return players.flatMap(roll => {
    const probability = engine.probability(roll)
    return Object.keys(outcomes).map(want => ({
      want, rollAt: roll, ordinal: natural.rolls.indexOf(roll) + 1,
      multiple: natural.rolls.length > 1, probability: probability[want],
      result: probability[want] ? forced(engine, state, spec, roll, want) : undefined,
    }))
  })
}

const inventory = view => Object.fromEntries(view.inventory.map(item => [item.id, item.count]))
const difference = (left, right) => {
  const seen = new Set(right)
  return [...new Set(left)].filter(item => !seen.has(item)).sort()
}

export function stateDiff(before, after) {
  const result = {}
  for (const key of ['location', 'health', 'attributes', 'time', 'stage', 'ending', 'fainted']) {
    if (!equal(before[key], after[key])) result[key] = [before[key], after[key]]
  }
  const oldItems = inventory(before)
  const newItems = inventory(after)
  const items = Object.fromEntries([...new Set([...Object.keys(oldItems), ...Object.keys(newItems)])]
    .sort().filter(id => oldItems[id] !== newItems[id]).map(id => [id, [oldItems[id] ?? 0, newItems[id] ?? 0]]))
  if (Object.keys(items).length) result.inventory = items
  const added = difference(after.facts, before.facts)
  const removed = difference(before.facts, after.facts)
  if (added.length || removed.length) result.facts = { added, removed }
  return result
}

export function resultRecord(engine, state, result) {
  const menu = engine.choices(result.state)
  return JSON.parse(JSON.stringify({
    text: result.text, prefixes: result.prefixes ?? [],
    diff: stateDiff(engine.view(state), engine.view(result.state)),
    rolls: result.rolls, forced: Boolean(result.forced),
    menu: { mode: menu.mode, slot: menu.slot, choices: menu.choices.map(({ id, label }) => ({ id, label })) },
  }))
}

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
  for (const [key, label] of [['added', '新增事实'], ['removed', '消失事实']]) {
    const facts = diff.facts?.[key] ?? []
    if (facts.length) lines.push(`${label} ${facts.length} 条，${facts.slice(0, 4).map(engine.factText).join('、')}${facts.length > 4 ? '…' : ''}`)
  }
  return lines.join('；') || '状态无变化'
}

export function groupResults(rows) {
  const groups = new Map()
  for (const row of rows) {
    const key = JSON.stringify([row.record?.prefixes ?? [], row.result?.reply ?? row.record?.text, row.record?.diff])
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
  const menuChanged = original.mode !== record.menu.mode || original.slot !== record.menu.slot ||
    !equal(original.choices.map(choice => choice.id), record.menu.choices.map(choice => choice.id))
  const empty = Object.keys(record.diff).length === 1 && record.diff.time &&
    !record.text.trim() && !record.prefixes.some(text => text.trim()) && !menuChanged
  return { ...option, record, spec, empty: Boolean(empty) }
}

export function branchEffect(diff) {
  return JSON.stringify([diff.location, diff.facts, diff.stage])
}

export function situation(engine, state) {
  const view = engine.view(state)
  const menu = engine.choices(state)
  return JSON.stringify([view.stage, view.ending, view.location, inventory(view),
    view.attributes, view.known, view.met, view.fainted, view.health, [...new Set(view.facts)].sort(),
    menu.mode, menu.slot ?? null, menu.choices.map(choice => choice.id).sort()])
}
