// 每样能带走的东西，在 r4 试玩到过的各种场合里临时放到玩家手上，看它在哪里有用。
import { readdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const bench = 'E:/_workSpace/_Agents/gamebot/plugin/review/bench'
const load = f => import(pathToFileURL(join(bench, f)).href)
const { openWorld } = await load('kit-loader.mjs')
const { execute, branchActions } = await load('actions.mjs')
const root = 'E:/_workSpace/_Agents/gamebot/team/review/r4'
const json = f => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null
const engine = await openWorld(join(root, 'play'))
const raw = json(join(root, 'play/content/items.json'))
const defs = Array.isArray(raw) ? raw : Object.values(raw).find(Array.isArray) ?? Object.values(raw)
const portable = defs.filter(i => i.traits?.includes('portable') && !i.fixed)
const contexts = new Map()
for (const name of readdirSync(join(root, 'players')).sort()) {
  const dir = join(root, 'players', name), session = json(join(dir, 'session.json')); if (!session?.steps?.length) continue
  let state = engine.restore(json(join(dir, 'checkpoints/0.json')))
  for (const [i, step] of session.steps.entries()) {
    state = execute(engine, state, step.option, { recorded: step, step: i + 1 }).state
    const v = engine.view(state)
    const key = JSON.stringify([v.location, v.encounterTarget?.id ?? null, v.people.map(p => p.id).sort()])
    if (!contexts.has(key)) contexts.set(key, state)
  }
}
const withItem = (state, id) => {
  const snap = structuredClone(state), d = snap.data
  d.facts = d.facts.filter(f => !(f.startsWith(`holder(${id},`) || f.startsWith(`at(${id},`)))
  d.facts.push(`holder(${id}, player)`)
  return engine.restore(snap)
}
const label = path => path.filter(c => !['open', 'hold', 'cancel'].includes(c.type)).map(c => c.label).join(' / ')
const use = new Map(portable.map(i => [i.id, { name: i.name, traits: i.traits, special: new Set(), own: new Set(), give: new Map(), failed: 0 }]))
const giveAll = new Map() // 人 -> 反馈 -> 东西数
const t0 = Date.now()
for (const [, state] of contexts) {
  const base = branchActions(engine, state), v = base.view
  const held = new Set(v.inventory.map(i => i.id))
  for (const item of portable) {
    if (held.has(item.id)) continue
    const u = use.get(item.id)
    let s, found
    try { s = withItem(state, item.id); found = branchActions(engine, s).found } catch { u.failed++; continue }
    for (const [id, path] of found) {
      if (base.found.has(id)) continue
      const last = path.at(-1)
      if (last.type === 'pick' && last.action === 'give') {
        if (u.give.has(last.target)) continue
        let text = ''
        try { text = execute(engine, s, engine.actionSpec(path)).text } catch { continue }
        const short = /^[一半两几][一-龥]/.test(item.name) ? item.name.slice(2) : item.name
        text = text.replaceAll(item.name, '□').replaceAll(short, '□').replace(/×d+/g, '')
        u.give.set(last.target, text)
        const m = giveAll.get(last.target) ?? new Map(); m.set(text, (m.get(text) ?? 0) + 1); giveAll.set(last.target, m)
      } else if (last.target === item.id) u.own.add(last.label)
      else u.special.add(`${v.place}：${label(path)}`)
    }
  }
}
const rows = []
for (const [id, u] of use) {
  // 这个人对这样东西的反馈，别的东西里没有第二样相同的，才算专门的反应
  const specific = [...u.give].filter(([who, text]) => (giveAll.get(who)?.get(text) ?? 0) === 1).map(([who]) => engine.name(who))
  rows.push({ id, name: u.name, traits: u.traits.filter(t => t !== 'portable'), special: [...u.special], own: [...u.own], specific, asked: u.give.size, failed: u.failed })
}
writeFileSync(process.argv[2], JSON.stringify(rows))
const generic = new Set(['打量', '放下', '拿起'])
const dead = rows.filter(r => !r.special.length && !r.specific.length && !r.own.some(a => !generic.has(a)))
console.log({ 场合: contexts.size, 能带走的东西: portable.length, 用时秒: Math.round((Date.now() - t0) / 1000) })
console.log({ 有专门过法或地点动作: rows.filter(r => r.special.length).length, 有人对它有专门反应: rows.filter(r => r.specific.length).length,
  自身有打量放下之外的动作: rows.filter(r => r.own.some(a => !generic.has(a))).length, 三样都没有: dead.length })
const share = rows.map(r => r.asked ? r.specific.length / r.asked : 0)
console.log('每样东西问过的人数中位', rows.map(r => r.asked).sort((a, b) => a - b)[rows.length >> 1])
const sample = [...giveAll].sort((a, b) => [...b[1].values()].reduce((x, y) => x + y, 0) - [...a[1].values()].reduce((x, y) => x + y, 0)).slice(0, 4)
for (const [who, m] of sample) console.log(' ', engine.name(who), '收到', [...m.values()].reduce((x, y) => x + y, 0), '样，反馈', m.size, '种：', [...m].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n]) => n + '× ' + t.slice(0, 40).split(String.fromCharCode(10)).join(" ")).join(' ｜ '))
const onlyGive = rows.filter(r => !r.special.length && !r.own.some(a => !generic.has(a)))
console.log('没有专门过法、自身也只能打量放下的', onlyGive.length, '样；其中没有任何人有专门反应的', onlyGive.filter(r => !r.specific.length).length)
console.log('只有个别人有反应：' + onlyGive.filter(r => r.specific.length).map(r => r.name + '（' + r.specific.slice(0, 3).join('、') + (r.specific.length > 3 ? '等' + r.specific.length + '人' : '') + '）').join('；'))
console.log('三样都没有的：' + dead.map(r => r.name).join('、'))
console.log('—— 有专门过法的')
for (const r of rows.filter(r => r.special.length)) console.log(`  ${r.name}：${r.special.slice(0, 4).join('；')}${r.special.length > 4 ? ` 等 ${r.special.length} 处` : ''}`)
console.log('自身动作', JSON.stringify(Object.entries(rows.flatMap(r => r.own).reduce((h, a) => (h[a] = (h[a] ?? 0) + 1, h), {})).sort((a, b) => b[1] - a[1]).slice(0, 15)))
