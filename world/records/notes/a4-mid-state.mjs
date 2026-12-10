import { readFileSync, readdirSync } from 'node:fs'
import { createApi } from './api.mjs'
const { respond } = createApi()

const asArr = v => v === undefined ? [] : Array.isArray(v) ? v : [v]
// 把任意「条件对象」变成一个字符串愿望（fact / knows / present / at / has …）
function atomOf(x) {
  if (x === null || x === undefined) return null
  if (typeof x === 'string') return x
  if (typeof x !== 'object') return String(x)
  if (x.fact) return 'fact:' + x.fact
  if (x.knows) return 'knows:' + x.knows
  if (x.present) return 'present:' + x.present
  if (x.has) return 'has:' + x.has
  if (x.at) return 'at:' + x.at
  return null
}
function mergeDnf(groups) {
  return groups.reduce((acc, g) => ({
    pos: [...asArr(acc.pos), ...asArr(g.pos)],
    neg: [...asArr(acc.neg), ...asArr(g.neg)],
  }), {})
}
function dnf(w) {
  if (!w || typeof w !== 'object') return [{}]
  if (Array.isArray(w)) return w.flatMap(x => dnf(x))
  if (w.not !== undefined) {
    const inner = w.not
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      if (inner.or) return [mergeDnf(inner.or.flatMap(x => dnf({ not: x })))]
      if (inner.and) return inner.and.flatMap(x => dnf({ not: x }))
    }
    const a = atomOf(inner)
    return a ? [{ neg: a }] : [{}]
  }
  if (w.or) return w.or.flatMap(x => dnf(x))
  if (w.and) return [mergeDnf(w.and.flatMap(x => dnf(x)))]
  const a = atomOf(w)
  return a ? [{ pos: a }] : [{}]
}
const norm = g => ({ need: asArr(g.pos), notNeed: asArr(g.neg) })
// 「只比 fact 前缀的」——knows/present 这类运行时不由 facts 表达，先跳过该组
const factOnly = g => g.need.every(x => x.startsWith('fact:')) && g.notNeed.every(x => x.startsWith('fact:'))

const factSets = []
for (const f of readdirSync('records/starts').filter(x => x.endsWith('.json'))) {
  let s; try { s = JSON.parse(readFileSync('records/starts/' + f, 'utf8')) } catch { continue }
  if (s.author !== 'a4') continue
  let id = respond({op:'new', seed: s.seed ?? 1}).state
  let ok = true
  for (const a of s.actions) { const r = respond({op:'choose', state:id, choice:a.choice, ...(a.outcome === undefined ? {} : {outcome:a.outcome})}); if (r.error) { ok = false; break } id = r.state }
  if (!ok) continue
  const seen = new Set([id]); const q = [id]; let steps = 0
  while (q.length && steps < 2500) {
    const cur = q.shift()
    factSets.push(new Set(respond({op:'choices', state:cur}).audit?.view?.facts ?? []))
    for (const c of (respond({op:'choices', state:cur}).choices ?? [])) {
      if (steps++ > 2500) break
      const r = respond({op:'choose', state:cur, choice:c.id})
      if (r.error || !r.state || seen.has(r.state)) continue
      seen.add(r.state); q.push(r.state)
    }
  }
}
const opts = []
for (const p of readdirSync('content/parts').filter(f => f.startsWith('a4-') && f.endsWith('.json'))) {
  const d = JSON.parse(readFileSync('content/parts/' + p, 'utf8'))
  const walk = (n) => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) { n.forEach(walk); return }
    if (typeof n.id === 'string' && n.label) opts.push({ id: n.id, groups: dnf(n.shown_when ?? {}).map(norm) })
    for (const k of Object.keys(n)) if (k !== 'outcomes') walk(n[k])
  }
  walk(d)
}
const sat = (g, fs) => {
  const need = g.need.filter(x => x.startsWith('fact:')).map(x => x.slice(5))
  const neg = g.notNeed.filter(x => x.startsWith('fact:')).map(x => x.slice(5))
  return need.every(f => fs.has(f)) && neg.every(f => !fs.has(f))
}
const unreach = []
for (const o of opts) {
  if (!o.groups.some(g => g.need.length + g.notNeed.length > 0 && g.need.concat(g.notNeed).every(x => x.startsWith('fact:')) && g && factSets.some(fs => sat(g, fs)))) unreach.push(o)
}
console.log('中间状态数:', factSets.length, '| option:', opts.length)
console.log('中间态下【纯 fact 条件】不可达的:', unreach.length)
for (const u of unreach.slice(0, 15)) {
  const g = u.groups.map(x => '[' + x.need.map(s=>s.slice(5)).join(',') + '|-' + x.notNeed.map(s=>s.slice(5)).join(',') + ']').join(' 或 ')
  console.log('  ·', u.id.padEnd(28), g.slice(0, 85))
}
