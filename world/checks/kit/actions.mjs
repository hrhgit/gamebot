// 按稳定标识执行选项，并描述同一起点上的可见结果。
import { isDeepStrictEqual as equal } from 'node:util'
import { outcomes, sameRoll } from './engine.mjs'

export function actionSpec(path) {
  const last = path.at(-1)
  const significant = path.filter(choice => !['open', 'hold', 'cancel'].includes(choice.type))
  return {
    identity: 4,
    path: path.map(({ id, label }) => ({ id, label })),
    label: significant.length ? significant.map(choice => choice.label).join(' / ') : last.label,
    action: last.action, target: last.target, targetName: last.targetName, person: last.actorKind === '人',
  }
}

function findChoice(engine, state, option, pathIndex, step) {
  const requested = option.path[pathIndex]
  const menu = engine.choices(state).choices
  const choice = engine.matchChoice(menu, requested, option, pathIndex === option.path.length - 1)
  if (choice) return choice
  const where = step === undefined ? '这一步' : `第 ${step} 步`
  throw new Error(`${where}对不上，原来选「${requested.label}」，当前选项${menu.length
    ? `有 ${menu.length} 项 ${menu.slice(0, 8).map(item => `「${item.label}」`).join('、')}${menu.length > 8 ? '等' : ''}`
    : '为空'}，请检查游戏版本或先看当前这一屏`)
}

function runPath(engine, initial, spec, { step, patches = [], legacyDice } = {}) {
  let state = initial
  const prefixes = []
  const actionPrefixes = []
  const rolls = []
  const locations = new Set()
  const seen = new Set()
  let voice = false
  let unknownVoice = false
  let completed = false
  let faintedNow = false
  let unverifiedDice = false
  const selected = []
  let result
  for (let pathIndex = 0; pathIndex < spec.path.length; pathIndex++) {
    const choice = findChoice(engine, state, spec, pathIndex, step)
    selected.push(choice)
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
    unverifiedDice ||= result.unverifiedDice
    result.locations.forEach(location => locations.add(location))
    result.seen.forEach(person => seen.add(person))
    if (!final && result.text) {
      prefixes.push(result.text)
      if (choice.type !== 'cancel') actionPrefixes.push(result.text)
    }
  }
  return { ...result, option: actionSpec(selected), prefixes, actionPrefixes, voice, unknownVoice, rolls, completed, faintedNow,
    unverifiedDice, locations: [...locations], seen: [...seen],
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
  if (natural.unverifiedDice) throw new Error('这一步有未核实的判定，请去掉 --want 或更新检查工具')
  const roll = natural.rolls.find(candidate => candidate.player && (!rollAt || sameRoll(candidate, rollAt)))
  if (!roll) throw new Error('没有这个可指定的玩家判定，请先看当前选项或去掉 --want')
  if (roll.inferred) throw new Error('引擎未提供可核对的判定分档，请去掉 --want 用自然掷骰')
  return forced(engine, state, spec, roll, want)
}

function forced(engine, state, spec, roll, want, preview = false) {
  const probabilities = engine.probability(roll)
  if (!probabilities[want]) throw new Error(`这次判定不可能「${outcomes[want]}」，请改选有概率的结果`)
  const dice = engine.force(roll, want)
  const result = runPath(engine, state, spec, { patches: [{ ...roll, dice }] })
  if (result.unverifiedDice) {
    if (preview) return result
    throw new Error('指定后这一步有未核实的判定，请更新检查工具')
  }
  if (!result.rolls.some(item => sameRoll(item, roll) && item.forced && item.outcome === want)) {
    throw new Error('指定结果和实际判定对不上，请检查引擎适配')
  }
  return { ...result, selectedRoll: roll }
}

export function alternatives(engine, state, spec) {
  const natural = runPath(engine, state, spec)
  const players = natural.rolls.filter(roll => roll.player && !roll.inferred)
  if (!players.length || natural.unverifiedDice) return [{ result: natural }]
  return players.flatMap(roll => {
    const probability = engine.probability(roll)
    return Object.keys(outcomes).map(want => ({
      want, rollAt: roll, ordinal: natural.rolls.indexOf(roll) + 1,
      multiple: natural.rolls.length > 1, probability: probability[want],
      result: probability[want] ? forced(engine, state, spec, roll, want, true) : undefined,
    }))
  })
}

export function tryWorst(engine, state, spec) {
  const patches = []
  for (;;) {
    const result = runPath(engine, state, spec, { patches })
    if (result.unverifiedDice) return { reason: '有未核实的判定' }
    const players = result.rolls.filter(roll => roll.player)
    if (patches.some((patch, index) => {
      const actual = players[index]
      return !actual || !sameRoll(patch, actual) || actual.inferred || !actual.forced || actual.outcome !== patch.want
    })) return { reason: '指定后对不上原来的判定' }

    const roll = players[patches.length]
    if (!roll) return { result, fallbacks: result.rolls.flatMap((actual, rollIndex) =>
      actual.player && actual.outcome !== 'failure' ? [{ rollIndex, outcome: actual.outcome, reason: '掷不出失败' }] : []) }
    if (roll.inferred) return { reason: '引擎的实际判定分档待核实' }
    const odds = engine.probability(roll)
    const want = ['failure', 'partial', 'success'].find(outcome => odds[outcome] > 0)
    if (!want) return { reason: '找不到可达到的判定分档' }
    let dice
    try { dice = engine.force(roll, want) } catch (error) { return { reason: error.message } }
    patches.push({ ...roll, dice, want })
  }
}

export function repeatComparable(engine, state, spec, recorded) {
  const rolls = recorded.rolls ?? []
  const legacy = rolls.some(roll => roll.pathIndex === undefined)
  const checkLegacy = result => {
    if (legacy && result.rolls.length > 1) throw new Error('旧记录缺少判定位置信息，目标版本有多处可能对应的判定')
    if (result.unverifiedDice || recorded.unverifiedDice) throw new Error('这一步有未核实的判定，无法核对判定位置和结果')
  }
  if (legacy && recorded.forced) checkLegacy(runPath(engine, state, spec))
  const targets = rolls.filter(roll => roll.forced)
  if (recorded.forced && !targets.length && rolls.length) targets.push(rolls[0])
  if (recorded.forced && !targets.length) throw new Error('原记录未保存指定判定的分档')
  let result = execute(engine, state, spec, { recorded })
  checkLegacy(result)
  if (!targets.length) return result
  const match = (candidate, target) => target.pathIndex === undefined
    ? candidate.player && candidate === result.rolls[0] : sameRoll(candidate, target)
  if (targets.every(target => result.rolls.some(roll => match(roll, target) &&
      !roll.inferred && roll.outcome === target.outcome))) return result
  const patches = []
  for (const target of targets) {
    result = runPath(engine, state, spec, { patches })
    const roll = result.rolls.find(candidate => match(candidate, target))
    if (!roll || roll.inferred) throw new Error('目标版本对不上原来指定的那次判定')
    if (!engine.probability(roll)[target.outcome]) {
      throw new Error(`目标版本掷不出原来指定的「${outcomes[target.outcome]}」`)
    }
    patches.push({ ...roll, dice: engine.force(roll, target.outcome) })
  }
  result = runPath(engine, state, spec, { patches })
  checkLegacy(result)
  if (!targets.every(target => result.rolls.some(roll => match(roll, target) &&
      roll.forced && !roll.inferred && roll.outcome === target.outcome))) {
    throw new Error('目标版本无法复现原来指定的判定分档')
  }
  return result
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
  const memory = Object.fromEntries([...new Set([...Object.keys(before.memory ?? {}), ...Object.keys(after.memory ?? {})])]
    .sort().flatMap(id => {
      const a = before.memory?.[id] ?? []
      const b = after.memory?.[id] ?? []
      return equal(a, b) ? [] : [[id, [a, b]]]
    }))
  if (Object.keys(memory).length) result.memory = memory
  return result
}

export function resultRecord(engine, state, result) {
  const menu = engine.choices(result.state)
  return JSON.parse(JSON.stringify({
    text: result.text, prefixes: result.prefixes ?? [],
    diff: stateDiff(engine.view(state), engine.view(result.state)),
    rolls: result.rolls, forced: Boolean(result.forced),
    ...(result.unverifiedDice ? { unverifiedDice: true } : {}),
    menu: { mode: menu.mode, slot: menu.slot, slotIndex: menu.slotIndex, choices: menu.choices.map(({ id, label }) => ({ id, label })) },
  }))
}

