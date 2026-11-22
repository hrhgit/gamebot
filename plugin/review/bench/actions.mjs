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
  return JSON.stringify([diff.location, diff.facts, diff.stage, diff.health, diff.memory])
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
