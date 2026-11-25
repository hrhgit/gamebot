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
const seenCase = new Set(), echoes = []
const sayText = r => JSON.stringify([r.prefixes ?? [], r.text])
function echo(key, C, A) {
  if (seenCase.has(key)) return
  seenCase.add(key)
  const out = { key, acts: 0, actDiff: [], talk: 0, talkDiff: [], talkGone: 0, skipped: 0 }
  const a = actions(C), b = actions(A)
  for (const [id, item] of a.found) {
    if (item.path.at(-1).type === 'move') continue
    try {
      const spec = engine.actionSpec(item.path)
      const x = execute(engine, C, spec), y = execute(engine, A, spec)
      if (JSON.stringify(x.rolls.map(r => r.outcome)) !== JSON.stringify(y.rolls.map(r => r.outcome))) { out.skipped++; continue }
      out.acts++
      if (sayText(x) !== sayText(y)) out.actDiff.push(item.label)
    } catch { out.skipped++ }
  }
  for (const person of a.view.people) {
    let templates
    try { const menu = engine.objectMenu(engine.walkMenu(C).state, person.id); templates = engine.talkMenu(menu.state, menu.path) } catch { continue }
    for (const entry of templates) {
      let paths
      try { paths = engine.talkFillings(entry, 4).paths } catch { continue }
      for (const p of paths) {
        let x
        try { x = execute(engine, C, engine.actionSpec(p)) } catch { continue }
        let y
        try { y = execute(engine, A, engine.actionSpec(p)) } catch { out.talkGone++; continue }
        if (JSON.stringify(x.rolls.map(r => r.outcome)) !== JSON.stringify(y.rolls.map(r => r.outcome))) { out.skipped++; continue }
        out.talk++
        if (sayText(x) !== sayText(y)) out.talkDiff.push(person.name + ' / ' + entry.title)
      }
    }
  }
  echoes.push(out)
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
          const cls = compare(after, actions(v.result.state), chosenId); rows.push({ kind: '掷骰', cls }); if (cls === '只有事实不同') echo(['掷骰', before.view.place, step.option.label, v.want, roll.outcome].join(' · '), result.state, v.result.state)
        }
      }
      if (before.view.location === after.view.location) {
        const here = new Set([after.view.location, 'player', ...after.view.people.map(p => p.id), ...after.view.items.map(p => p.id), ...after.view.inventory.map(p => p.id)])
        for (const [id, a] of before.found) {
          if (id === chosenId || after.found.has(id) || !(here.has(a.target) || a.strategy)) continue
          try {
            const r = execute(engine, state, engine.actionSpec(a.path))
            const cls = compare(after, actions(r.state), chosenId); rows.push({ kind: '其他', cls }); if (cls === '只有事实不同') echo(['选项', before.view.place, a.label, step.option.label].join(' · '), result.state, r.state)
          } catch { failed++ }
        }
      }
    }
    state = result.state; before = after
  }
}

writeFileSync(process.argv[3], echoes.map(r => JSON.stringify(r)).join(String.fromCharCode(10)) + String.fromCharCode(10))
const n = echoes.length
const act = echoes.filter(e => e.actDiff.length).length, talk = echoes.filter(e => !e.actDiff.length && (e.talkDiff.length || e.talkGone)).length
console.log({ 只差事实的不同岔口: n, 当场动作的回应就不同: act, 只在对话里不同: talk, 当场照不出来: n - act - talk,
  平均比较的动作: (echoes.reduce((s, e) => s + e.acts, 0) / n).toFixed(1), 平均比较的句子: (echoes.reduce((s, e) => s + e.talk, 0) / n).toFixed(1) })
for (const e of echoes.slice(0, 60)) console.log(' ', e.key, '| 动作', e.actDiff.length + '/' + e.acts, [...new Set(e.actDiff)].slice(0, 2).join('、'), '| 对话', e.talkDiff.length + '/' + e.talk, e.talkGone ? '少了 ' + e.talkGone + ' 句' : '', [...new Set(e.talkDiff)].slice(0, 2).join('、'))
