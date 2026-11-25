// 每个岔口（掷骰的其他结果、被关掉的选项）：另一种走法之后的局面，和实际走的那种差在哪。
import { readdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const bench = 'E:/_workSpace/_Agents/gamebot/plugin/review/bench'
const { openWorld } = await import(pathToFileURL(join(bench, 'kit-loader.mjs')).href)
const { execute, alternatives } = await import(pathToFileURL(join(bench, 'actions.mjs')).href)
const base = join(process.argv[2], 'players')
const json = f => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null
let engine
function actions(S) {
  const found = new Map(), view = engine.view(S)
  const add = paths => { for (const path of paths) { const last = path.at(-1); found.set(last.id, { path, target: last.target, strategy: path.some(c => c.type === 's'), label: path.filter(c => !['open', 'hold', 'cancel'].includes(c.type)).map(c => c.label).join(' / ') || last.label }) } }
  if (view.encounter) { try { add(engine.actionPaths(S)) } catch {} }
  let walk
  try { walk = engine.walkMenu(S) } catch { return { found, view } }
  for (const c of engine.choices(walk.state).choices) if (!['open', 'cancel'].includes(c.type)) add([[...walk.path, c]])
  for (const entry of [...view.people, ...view.items, ...view.inventory]) { try { const obj = engine.objectMenu(walk.state, entry.id); add(engine.actionPaths(obj.state, obj.path)) } catch {} }
  return { found, view }
}
const facts = v => [...new Set(v.facts)].filter(f => !/^at\(char:/.test(f)).sort().join('\n')
const inv = v => JSON.stringify(v.inventory.map(i => [i.id, i.count]))
function compare(chosen, alt, chosenId) {
  const a = chosen.view, b = alt.view
  if (a.ending !== b.ending || a.stage !== b.stage) return '阶段或结局不同'
  if (a.location !== b.location) return b.location === undefined ? '?' : '人在不同的地方'
  const ids = s => [...s.found.keys()].sort().join('\n')
  const sameActs = ids(chosen) === ids(alt)
  const sameFacts = facts(a) === facts(b)
  if (!sameActs) return alt.found.has(chosenId) ? '还能再选原来那项' : '之后能做的事不同'
  if (!sameFacts) return '只有事实不同'
  if (a.health !== b.health || inv(a) !== inv(b) || JSON.stringify(a.attributes) !== JSON.stringify(b.attributes)) return '只有生命、物品或属性不同'
  return JSON.stringify(a.memory) === JSON.stringify(b.memory) ? '完全一样' : '只有人物记忆不同'
}
const rows = []
let failed = 0
for (const name of readdirSync(base).sort()) {
  const root = join(base, name), session = json(join(root, 'session.json')); if (!session?.steps?.length) continue
  engine ??= await openWorld(session.world, { kit: session.kit })
  let state = engine.restore(json(join(root, 'checkpoints/0.json')))
  let before = actions(state)
  for (const [i, step] of session.steps.entries()) {
    const result = execute(engine, state, step.option, { recorded: step, step: i + 1 })
    const after = actions(result.state)
    if (step.command === 'do') {
      const chosenId = result.option.path.at(-1).id
      const roll = result.rolls.find(r => r.player && !r.inferred)
      if (roll) {
        let variants = []
        try { variants = alternatives(engine, state, step.option) } catch { failed++ }
        for (const v of variants) {
          if (!v.result || v.result.unverifiedDice || !v.rollAt || !engine.sameRoll(v.rollAt, roll) || v.want === roll.outcome) continue
          rows.push({ kind: '掷骰', site: `${before.view.place} · ${step.option.label}`, alt: v.want, walked: roll.outcome, cls: compare(after, actions(v.result.state), chosenId) })
        }
      }
      if (before.view.location === after.view.location) {
        const here = new Set([after.view.location, 'player', ...after.view.people.map(p => p.id), ...after.view.items.map(p => p.id), ...after.view.inventory.map(p => p.id)])
        for (const [id, a] of before.found) {
          if (id === chosenId || after.found.has(id) || !(here.has(a.target) || a.strategy)) continue
          try {
            const r = execute(engine, state, engine.actionSpec(a.path))
            rows.push({ kind: a.strategy ? '关口过法' : '互斥选项', site: `${before.view.place} · ${a.label}`, alt: a.label, walked: step.option.label, cls: compare(after, actions(r.state), chosenId) })
          } catch { failed++ }
        }
      }
    }
    state = result.state; before = after
  }
}
writeFileSync(process.argv[3], rows.map(r => JSON.stringify(r)).join('\n') + '\n')
const table = {}
for (const r of rows) { const t = (table[r.kind] ??= {}); t[r.cls] = (t[r.cls] ?? 0) + 1 }
console.log({ failed, 总数: rows.length }); console.log(table)
const distinct = {}
const seen = new Set()
for (const r of rows) { const k = [r.kind, r.site, r.alt, r.walked].join('|'); if (seen.has(k)) continue; seen.add(k); const t = (distinct[r.kind] ??= {}); t[r.cls] = (t[r.cls] ?? 0) + 1 }
console.log('按不同的岔口去重后'); console.log(distinct)
