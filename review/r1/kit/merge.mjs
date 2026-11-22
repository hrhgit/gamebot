// 调度用：把各个 luna 登记的分支合并、去重，列出还没派出去的。只有调度方运行它。
//   node merge.mjs                               列出待查的分支，写 frontier.json
//   node merge.mjs --assign <序号> <luna 目录名>   把一条分支派给一个新 luna：建目录、写好起点日志
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROUND, fingerprint, open, replay } from './lib.mjs'

const lunaDir = join(ROUND, 'luna')
const assignedPath = join(ROUND, 'assigned.json')
const assigned = existsSync(assignedPath) ? JSON.parse(readFileSync(assignedPath, 'utf8')) : []
const { game, model } = await open('play')

const seen = new Map()
for (const name of readdirSync(lunaDir).sort()) {
  const file = join(lunaDir, name, 'branches.jsonl')
  if (!existsSync(file)) continue
  const ownLog = existsSync(join(lunaDir, name, 'log.json')) ? JSON.parse(readFileSync(join(lunaDir, name, 'log.json'), 'utf8')).picks : []
  for (const line of readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
    let entry
    try { entry = JSON.parse(line) } catch { continue }
    // “接着走”如果这个试玩员自己后来已经接着走过了（它的整条路以这一段开头且更长），就不用再派。
    if (entry.next === 0 && ownLog.length > entry.picks.length && entry.picks.every((pick, index) => ownLog[index] === pick)) continue
    const picks = entry.next > 0 ? [...entry.picks, entry.next] : entry.picks
    const done = replay(game, { seed: entry.seed, picks })
    if (done.broken !== null) continue
    const state = game.get(done.stateId)
    const fp = fingerprint(state, model)
    if (seen.has(fp)) { seen.get(fp).from.push(name); continue }
    seen.set(fp, {
      fp, seed: entry.seed, picks, stage: state.stage,
      place: game.world.name(model.whereIs(state, model.PLAYER)),
      label: entry.label, why: entry.why, from: [name], ended: Boolean(state.ending),
    })
  }
}
const taken = new Set(assigned.map(item => item.fp))
const pending = [...seen.values()].filter(item => !taken.has(item.fp) && !item.ended)
writeFileSync(join(ROUND, 'frontier.json'), JSON.stringify({ pending, assigned }, null, 1))

const at = process.argv.indexOf('--assign')
if (at >= 0) {
  const item = pending[Number(process.argv[at + 1]) - 1]
  const name = process.argv[at + 2]
  if (!item || !name) { console.log('用法：node merge.mjs --assign <序号> <luna 目录名>'); process.exit(1) }
  const dir = join(lunaDir, name)
  if (existsSync(dir)) { console.log(`${name} 已经存在。`); process.exit(1) }
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'log.json'), JSON.stringify({ seed: item.seed, picks: item.picks, strict: true }))
  assigned.push({ fp: item.fp, luna: name, stage: item.stage, place: item.place, label: item.label, why: item.why, picks: item.picks.length })
  writeFileSync(assignedPath, JSON.stringify(assigned, null, 1))
  console.log(`已把「${item.label}」（${item.stage} · ${item.place} · 已选 ${item.picks.length} 次）派给 ${name}。`)
} else {
  console.log(`已派出 ${assigned.length} 条，待查 ${pending.length} 条：`)
  pending.forEach((item, index) => console.log(`${String(index + 1).padStart(3)}. [${item.stage} · ${item.place} · 已选 ${item.picks.length} 次] ${item.label} —— ${item.why}（来自 ${item.from.join('、')}）`))
}
