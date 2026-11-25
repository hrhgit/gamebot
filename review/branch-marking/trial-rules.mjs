// 从条件倒推的试跑：取一个人物的全部规则，逐条在他面前造出条件成立的局面，触发，看这条规则是不是真的答了；
// 再在原局面上触发一次，比较两边的回应。
// 用法：node trial-rules.mjs <人物标识> <结果文件>
import { readdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const bench = 'E:/_workSpace/_Agents/gamebot/plugin/review/bench'
const load = f => import(pathToFileURL(join(bench, f)).href)
const { openWorld } = await load('kit-loader.mjs')
const { execute, branchActions } = await load('actions.mjs')
const root = 'E:/_workSpace/_Agents/gamebot/team/review/r4'
const who = process.argv[2] ?? 'char:ferryman'
const json = f => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null
const engine = await openWorld(join(root, 'play'))
const rules = []
for (const f of readdirSync(join(root, 'play/rules')).filter(f => f.endsWith('.json')).sort()) {
  const j = json(join(root, 'play/rules', f)); const arr = Array.isArray(j) ? j : j.rules ?? []
  for (const r of arr) if (r?.id && [].concat(r.who).includes(who)) rules.push({ ...r, file: f })
}
// 找一个他在场、玩家没被拦住的真实局面
let base
find: for (const name of readdirSync(join(root, 'players')).sort()) {
  const dir = join(root, 'players', name), session = json(join(dir, 'session.json')); if (!session?.steps?.length) continue
  let state = engine.restore(json(join(dir, 'checkpoints/0.json')))
  for (const [i, step] of session.steps.entries()) {
    state = execute(engine, state, step.option, { recorded: step, step: i + 1 }).state
    const v = engine.view(state)
    if (!v.encounter && v.people.some(p => p.id === who)) { base = state; break find }
  }
}
if (!base) { console.log('没有找到他在场的局面'); process.exit() }
const v0 = engine.view(base)
console.log(`${engine.name(who)} · 规则 ${rules.length} 条 · 基础局面：${v0.place}，主线 ${v0.stageName}，手上 ${v0.inventory.map(i => i.name).join('、')}`)
const sub = s => s.replaceAll('$self', who).replace(/\$(?:who|speaker|actor)\b/g, 'player')
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function arrange(rule, state) {
  const snap = structuredClone(state), d = snap.data, binds = {}, notes = []
  const fill = s => sub(s).replace(/\$\w+/g, m => binds[m] ?? m)
  const setFact = raw => {
    let text = fill(raw); const neg = text.startsWith('not '); if (neg) text = text.slice(4)
    if (/\$\w+|\?/.test(text)) {
      const vars = text.match(/\$\w+/g) ?? []
      const re = new RegExp('^' + esc(text).replace(/\\\$\w+|\\\?/g, '([^,()]+)') + '$')
      const hit = d.facts.find(f => re.test(f))
      if (neg) { d.facts = d.facts.filter(f => !re.test(f)); return }
      if (!hit) { notes.push('变量对不上：' + raw); return }
      const m = re.exec(hit); vars.forEach((name, i) => { binds[name] ??= m[i + 1] }); return
    }
    const has = d.facts.includes(text), stored = d.facts.includes('not ' + text)
    if (neg) d.facts = d.facts.filter(f => f !== text)
    else { if (stored) d.facts = d.facts.filter(f => f !== 'not ' + text); if (!has) d.facts.push(text) }
  }
  const apply = c => {
    if (typeof c === 'string') return notes.push('中文前提：' + c)
    if (c.any) return apply(c.any[0])
    if (c.all) return c.all.forEach(apply)
    if (c.fact !== undefined) return setFact(c.fact)
    if (c.compare !== undefined) {
      const key = `${c.compare}(${fill(c.of ?? 'world')})`; const t = c.to
      d.numbers[key] = { '>=': t, '>': t + 1, '<=': t, '<': t - 1, '==': t, '=': t, '!=': t + 1 }[c.op] ?? t; return
    }
    if (c.remembers !== undefined) {
      const s = fill(c.remembers); const by = fill(c.by ?? '$speaker')
      const rec = s.startsWith('{') ? { step: d.step - 1, said: s, by, to: who } : { step: d.step - 1, saw: s }
      if (/\$\w+/.test(s)) notes.push('记忆里有变量：' + c.remembers)
      ;(d.memory[who] ??= []).push(rec); return
    }
    if (c.not_remembers !== undefined) return
    notes.push('不认识的条件：' + JSON.stringify(c).slice(0, 60))
  }
  for (const c of rule.if ?? []) apply(c)
  return { snap, notes }
}
function trigger(rule, state) {
  const when = rule.when ?? {}
  if (when.heard) {
    const menu = engine.objectMenu(engine.walkMenu(state).state, who)
    const [path] = engine.searchSpeech(menu.state, menu.path, [when.heard])
    const type = /^{([^ :]+)/.exec(when.heard)?.[1]
    const more = []
    for (const entry of engine.talkMenu(menu.state, menu.path)) {
      if (entry.typed.data.ui.frames.at(-1).draft[0] !== 't:' + type) continue
      try { more.push(...engine.talkFillings(entry, 12).paths) } catch {}
    }
    return [...(path ? [path] : []), ...more].slice(0, 120).map(p => engine.actionSpec(p))
  }
  if (when.saw) {
    const m = /^(\S+): (\w+)\((.*)\)$/.exec(sub(when.saw)); if (!m) return []
    const [, , verb, args] = m
    const on = /(?:on|to|from|at)=([\w:]+)/.exec(args)?.[1], thing = /thing=([\w:]+)/.exec(args)?.[1]
    const { found } = branchActions(engine, state)
    for (const [, path] of found) {
      const last = path.at(-1)
      if (last.action !== verb) continue
      if (on && last.target !== on) continue
      if (thing && last.picked && last.picked !== thing) continue
      return [engine.actionSpec(path)]
    }
    return []
  }
  if (when.tick) {
    const wait = engine.choices(engine.walkMenu(state).state).choices.find(c => c.type === 'wait')
    return wait ? [engine.actionSpec([wait])] : []
  }
  return []
}
// 规则自己写的那句话里最长的一段不含变量的文字，用来认出是不是它答的
const texts = rule => (rule.then ?? []).map(t => t.text).filter(Boolean)
  .map(t => t.split(/\$\w+/).sort((a, b) => b.length - a.length)[0].slice(0, 24)).filter(t => t.length >= 6)
const rows = []
for (const rule of rules) {
  const row = { id: rule.id, when: Object.keys(rule.when ?? {})[0] ?? '无', conds: rule.if?.length ?? 0, file: rule.file }
  try {
    const { snap, notes } = arrange(rule, base)
    row.notes = notes
    let on
    try { on = engine.restore(snap) } catch (e) { row.result = '造出的局面引擎不认'; row.why = String(e.message).slice(0, 60); rows.push(row); continue }
    const specs = trigger(rule, on) ?? []
    if (!specs.length) { row.result = '触发不了'; rows.push(row); continue }
    const marks = texts(rule)
    const nows = (rule.then ?? []).map(t => t.now).filter(Boolean).map(sub).filter(t => !/\$|^not /.test(t))
    // 同一类话有多种说法，逐个试，直到这条规则答了为止
    let spec, a
    for (const candidate of specs) {
      let r; try { r = execute(engine, on, candidate) } catch { continue }
      const after = new Set(engine.view(r.state).facts)
      const fired = marks.length ? marks.some(m => r.text.includes(m)) : nows.length ? nows.every(f => after.has(f)) : null
      if (!a || fired) { spec = candidate; a = r; row.fired = fired }
      if (fired) break
    }
    if (!a) { row.result = '触发不了'; rows.push(row); continue }
    row.trigger = spec.label; row.tried = specs.length
    let b; try { b = execute(engine, base, spec) } catch { b = null }
    row.same = b ? b.text === a.text : null
    row.result = row.fired === true ? '答的就是这条' : row.fired === false ? '别的规则先答了' : '看不出是不是这条'
    row.on = a.text.replace(/\s+/g, ' ').slice(0, 70); row.off = b ? b.text.replace(/\s+/g, ' ').slice(0, 70) : '（原局面做不了）'
  } catch (e) { row.result = '出错'; row.why = String(e.message).slice(0, 80) }
  rows.push(row)
}
writeFileSync(process.argv[3], JSON.stringify(rows, null, 1))
const count = f => { const h = {}; for (const r of rows) { const k = f(r); h[k] = (h[k] ?? 0) + 1 } return h }
console.log('结果', count(r => r.result))
console.log('按触发方式', count(r => r.when + ' / ' + r.result))
const fired = rows.filter(r => r.fired === true)
console.log('答的就是这条的', fired.length, '其中和原局面的回应不同', fired.filter(r => r.same === false).length, '相同', fired.filter(r => r.same === true).length, '原局面做不了', fired.filter(r => r.same === null).length)
for (const k of ['触发不了', '别的规则先答了', '看不出是不是这条', '造出的局面引擎不认', '出错']) {
  const list = rows.filter(r => r.result === k); if (!list.length) continue
  console.log('——', k)
  for (const r of list.slice(0, 8)) console.log(`  ${r.id} · ${r.when} · ${(r.notes ?? []).join('；')}${r.why ? ' · ' + r.why : ''}${r.on ? ' → ' + r.on : ''}`)
}
