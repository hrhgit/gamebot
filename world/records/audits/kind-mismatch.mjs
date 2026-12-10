/*
 * 只读扫描：一个编号「写的法子」和「读的法子」对不上。
 *
 * 为什么要有它：a9 今晚定的一条——**静态断言 grep 词，会正好放过「写 learn、读 fact」这一类最常犯的错**。
 * 那条错误的表现是「条件永远不成立，项永远不出现」，而只查「不该在」的断言会全绿。
 *
 * 判据（机器可判）：
 *   - 问题：某个编号被读成 fact／thing／name／item／number 中的一种，而**全库没有任何写入者用那种法子写它**，
 *           但**别的法子写过它**——那就是写法与读法错配，读它的条件永远不成立。
 *   - 候选：被读、但**全库没有任何写入者**——可能由引擎或函数条件提供，要人看一眼。
 *
 * 扫描范围（抬头也打出来，免得「扫过且 0」和「没扫」看起来一样）：
 *   写入：changes 里的 now（含 not X）、learn + kind、give、add / set；含 outcomes.*.changes、事件 then、规则 then。
 *   读取：shown_when / if / when 里的 fact、knows + kind、has、compare；and / or / not 递归。
 *
 * 输出按作者分组（分件 owner）。问题栏非空时 exit 非零；候选栏永远 exit 0。
 */
import fs from 'node:fs'
import path from 'node:path'

const dir = process.argv[2] ?? path.join('content', 'parts')
const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'))
const writes = new Map()   // key -> Set(kind)
const reads = new Map()    // key -> Set(kind)
const at = new Map()       // key|kind -> [places]
const owners = new Map()   // key -> Set(owner)

const add = (map, key, kind, place, owner) => {
  if (typeof key !== 'string' || !key.trim()) return
  if (!map.has(key)) map.set(key, new Set())
  map.get(key).add(kind)
  const k = key + '|' + kind
  if (!at.has(k)) at.set(k, [])
  if (place && at.get(k).length < 6) at.get(k).push(place)
  if (owner) { if (!owners.has(key)) owners.set(key, new Set()); owners.get(key).add(owner) }
}
const KINDS = { now: 'fact', learn: 'thing', give: 'item', add: 'number', set: 'number' }
const effects = (list, file, place, owner) => {
  for (const c of list ?? []) {
    if (!c || typeof c !== 'object') continue
    if (typeof c.now === 'string') add(writes, c.now.replace(/^not\s+/, ''), 'fact', file + ' · ' + place, owner)
    if (typeof c.learn === 'string') add(writes, c.learn, c.kind === 'name' ? 'name' : 'thing', file + ' · ' + place, owner)
    if (typeof c.give === 'string') add(writes, String(c.give).replace(/^item:/, ''), 'item', file + ' · ' + place, owner)
    for (const k of ['add', 'set']) if (typeof c[k] === 'string') add(writes, c[k], 'number', file + ' · ' + place, owner)
    // then 里的 {say,do,text,changes} 也可以带状态后果（README：与状态后果混写）
    if (Array.isArray(c.changes)) effects(c.changes, file, place + '·then.changes', owner)
  }
}
const conds = (cond, file, place, owner) => {
  if (!cond || typeof cond !== 'object') return
  if (Array.isArray(cond)) { for (const c of cond) conds(c, file, place, owner); return }
  if (typeof cond.fact === 'string') add(reads, cond.fact.replace(/^not\s+/, ''), 'fact', file + ' · ' + place, owner)
  if (typeof cond.knows === 'string') add(reads, cond.knows, cond.kind === 'name' ? 'name' : 'thing', file + ' · ' + place, owner)
  if (typeof cond.has === 'string') add(reads, String(cond.has).replace(/^item:/, ''), 'item', file + ' · ' + place, owner)
  if (typeof cond.compare === 'string') add(reads, cond.compare, 'number', file + ' · ' + place, owner)
  for (const k of ['and', 'or', 'not', 'all', 'any']) if (cond[k]) conds(cond[k], file, place, owner)
}

for (const f of files) {
  let j
  try { j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) } catch { continue }
  const owner = j.owner ?? '?'
  const walk = (opts, mid) => {
    for (const o of opts ?? []) {
      const place = mid + '/' + o.id
      effects(o.changes, f, place, o.owner ?? owner)
      for (const k of Object.keys(o.outcomes ?? {})) effects(o.outcomes[k]?.changes, f, place + '/outcome:' + k, o.owner ?? owner)
      if (o.shown_when) conds(o.shown_when, f, place, o.owner ?? owner)
      if (o.options) walk(o.options, o.owner ? mid : mid)
    }
  }
  for (const m of j.menus ?? []) { if (m.shown_when) conds(m.shown_when, f, m.id, m.owner ?? owner); walk(m.options, m.id) }
  for (const e of j.events ?? []) { effects(e.then, f, 'event:' + e.id, e.owner ?? owner); if (e.if) conds(e.if, f, 'event:' + e.id, e.owner ?? owner) }
  for (const r of j.rules ?? []) { effects(r.then, f, 'rule:' + r.id, r.owner ?? owner); if (r.if) conds(r.if, f, 'rule:' + r.id, r.owner ?? owner); if (r.when) conds(r.when, f, 'rule:' + r.id, r.owner ?? owner) }
}

// 开局值也是写入者：content/world.json 的 initial（facts / numbers / holders / knownNames / knownThings）
try {
  const world = JSON.parse(fs.readFileSync(path.join('content', 'world.json'), 'utf8'))
  const init = world.initial ?? {}
  for (const k of init.facts ?? []) add(writes, k, 'fact', 'world.json · initial', 'world')
  for (const k of Object.keys(init.numbers ?? {})) add(writes, String(k).replace(/\(.*\)$/, ''), 'number', 'world.json · initial', 'world')
  for (const k of Object.keys(init.holders ?? {})) add(writes, String(k).replace(/^item:/, ''), 'item', 'world.json · initial', 'world')
  for (const k of init.knownNames ?? []) add(writes, k, 'name', 'world.json · initial', 'world')
  for (const k of init.knownThings ?? []) add(writes, k, 'thing', 'world.json · initial', 'world')
} catch { /* 没有 world.json 就只扫分件 */ }

const problems = [], candidates = []
for (const [key, readKinds] of reads) {
  const w = writes.get(key)
  for (const rk of readKinds) {
    if (!w) { candidates.push({ key, read: rk }); continue }
    if (w.has(rk)) continue
    problems.push({ key, read: rk, wrote: [...w].join(','), readAt: at.get(key + '|' + rk) ?? [], wroteAt: [...w].flatMap(k => at.get(key + '|' + k) ?? []) })
  }
}

const seen = new Set()
const unique = []
for (const p of problems) { const k = p.key + '|' + p.read; if (seen.has(k)) continue; seen.add(k); unique.push(p) }

const label = { fact: 'fact', thing: 'knows(thing)', name: 'knows(name)', item: 'has(item)', number: 'compare' }
console.log('扫了 ' + files.length + ' 个分件 + content/world.json 的 initial、' + writes.size + ' 个写入键、' + reads.size + ' 个读取键')
console.log('字段：写入 now/learn+kind/give/add/set（含 outcomes、事件 then、规则 then）；读取 fact/knows+kind/has/compare（and or not 递归）')
console.log('问题（机器可判：读的法子在这一库里没有写入者，却有别种写法）：' + unique.length)
for (const p of unique) {
  const owner = [...(owners.get(p.key) ?? ['?'])].join('、')
  console.log('  · [' + owner + '] ' + p.key + '：读作 ' + label[p.read] + '，但只被写成 ' + p.wrote)
  console.log('      读：' + p.readAt.join(' ； '))
  console.log('      写：' + p.wroteAt.join(' ； '))
}
console.log('候选（需要人看：被读、但全库没有写入者，可能由引擎或函数条件提供）：' + candidates.length)
for (const c of candidates.slice(0, 40)) console.log('  · ' + c.key + '：读作 ' + label[c.read] + '（' + (at.get(c.key + '|' + c.read) ?? []).slice(0, 2).join(' ； ') + '）')
if (candidates.length > 40) console.log('  （只列前 40 条）')
process.exitCode = unique.length ? 1 : 0