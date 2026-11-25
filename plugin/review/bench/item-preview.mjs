// 只试当前遭遇中新出现的过法，所有物品和结果都留在临时局面中。
import { diffText, execute, resultRecord } from './actions.mjs'
import { localFile, readJSON } from './files.mjs'

const definitions = new WeakMap()
const approach = path => {
  const last = path.at(-1)
  return last.type === 'pick' && last.picked ? JSON.stringify([last.action, last.target, last.picked]) : last.id
}

export function itemPreviews(engine, state, view, paths) {
  if (!view.encounter) return []
  if (!definitions.has(engine)) {
    let raw
    try { raw = readJSON(localFile(engine.root, 'content/items.json'), []) } catch { return [] }
    const items = Array.isArray(raw) ? raw : Object.values(raw).find(Array.isArray) ?? Object.values(raw)
    definitions.set(engine, items.filter(item => item?.traits?.includes('portable') && !item.fixed))
  }
  const held = new Set(view.inventory.map(item => item.id))
  const available = new Set(paths.map(approach))
  const lines = []
  for (const { id, name } of definitions.get(engine)) {
    if (held.has(id)) continue
    try {
      const snapshot = structuredClone(state)
      snapshot.data.facts = snapshot.data.facts.filter(fact => !fact.startsWith(`holder(${id},`) && !fact.startsWith(`at(${id},`))
      snapshot.data.facts.push(`holder(${id}, player)`)
      const arranged = engine.restore(snapshot)
      for (const path of engine.actionPaths(arranged)) {
        const last = path.at(-1)
        const key = approach(path)
        if (available.has(key) || last.action === 'give' || last.target === id) continue
        const option = engine.actionSpec(path), result = execute(engine, arranged, option)
        available.add(key)
        lines.push(`  带着${name} · ${option.label}`, `    ${result.text || diffText(engine, resultRecord(engine, arranged, result).diff) || '（无文字）'}`)
      }
    } catch { /* The game may reject a synthetic inventory. */ }
  }
  return lines.length ? ['', '物品过法预览', ...lines] : []
}
