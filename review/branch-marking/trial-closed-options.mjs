// 重放一轮的试玩记录，看每一步之后有哪些原本能做的事不能做了。
import { readdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const bench = 'E:/_workSpace/_Agents/gamebot/plugin/review/bench'
const { openWorld } = await import(pathToFileURL(join(bench, 'kit-loader.mjs')).href)
const { execute } = await import(pathToFileURL(join(bench, 'actions.mjs')).href)
const [round, from = '0', to = '999', out] = process.argv.slice(2)
const base = join(round, 'players')
const json = f => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null
const names = readdirSync(base).sort().slice(Number(from), Number(to))
let engine
function actions(S) {
  const found = new Map()
  const view = engine.view(S)
  const add = paths => { for (const path of paths) { const last = path.at(-1); found.set(last.id, { label: path.filter(c => !['open', 'hold', 'cancel'].includes(c.type)).map(c => c.label).join(' / ') || last.label, target: last.target, targetName: last.targetName, action: last.action, type: last.type, strategy: path.some(c => c.type === 's') || last.type === 's' }) } }
  if (view.encounter) { try { add(engine.actionPaths(S)) } catch {} }
  let walk
  try { walk = engine.walkMenu(S) } catch { return { found, view, stuck: true } }
  for (const c of engine.choices(walk.state).choices) if (!['open', 'cancel'].includes(c.type)) add([[...walk.path, c]])
  for (const entry of [...view.people, ...view.items, ...view.inventory]) {
    try { const obj = engine.objectMenu(walk.state, entry.id); add(engine.actionPaths(obj.state, obj.path)) } catch {}
  }
  return { found, view }
}
const rows = []
const stat = { steps: 0, failed: 0, ms: Date.now() }
for (const name of names) {
  const root = join(base, name)
  const session = json(join(root, 'session.json')); if (!session?.steps?.length) continue
  engine ??= await openWorld(session.world, { kit: session.kit })
  let state
  try { state = engine.restore(json(join(root, 'checkpoints/0.json'))) } catch (e) { stat.failed++; continue }
  let before = actions(state)
  for (const [i, step] of session.steps.entries()) {
    let result
    try { result = execute(engine, state, step.option, { recorded: step, step: i + 1 }) } catch (e) { stat.failed++; break }
    const after = actions(result.state)
    stat.steps++
    const chosen = result.option.path.at(-1).id
    const here = new Set([after.view.location, 'player', ...after.view.people.map(p => p.id), ...after.view.items.map(p => p.id), ...after.view.inventory.map(p => p.id)])
    const moved = before.view.location !== after.view.location
    const gone = [], closed = []
    for (const [id, a] of before.found) {
      if (id === chosen || after.found.has(id)) continue
      if (moved) continue
      ;(here.has(a.target) || a.strategy ? closed : gone).push({ id, ...a })
    }
    const opened = [...after.found].filter(([id]) => !before.found.has(id)).length
    rows.push({ player: name, step: i + 1, command: step.command, place: before.view.place, loc: before.view.location, stage: before.view.stage,
      label: step.option.label, action: step.option.action, chosen, moved, moveAction: step.option.action === 'move' || step.command !== 'do',
      encounter: before.view.encounter, size: before.found.size, closed, gone: gone.length, opened, rolls: step.rolls?.length ?? 0 })
    state = result.state
    before = after
  }
}
stat.ms = Date.now() - stat.ms
console.log(JSON.stringify(stat))
if (out) writeFileSync(out, rows.map(r => JSON.stringify(r)).join('\n') + '\n')
