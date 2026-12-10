/*
 * a1 结局专属 fact 检查：只由【会结束游戏的选项】写下的 fact，不能被【进行中的选项】正面读。
 *
 * 判据（2026-12-05 查清）：一个 fact 的全部写者都在 changes 里带 ending ——
 * 那它一写游戏就结束，所以任何进行中的 shown_when 正面读它都永远不成立。
 *
 * 而【否定读】是许可的：`not self_paid` 是用来防止重复押，那时 self_paid 可能已经写过——
 * 而写了就结束了，所以那个 not 其实也永远为真。但它是护栏，不是缺陷。
 *
 * 起点：全库实测 7 个这种 fact；而我手工数时只数到 4 个（漏了 sold_left / self_paid /
 * walked_away_from_kingdom —— 因为它们和 ending 写在同一 changes 里，看单条 now 看不出来）。
 *
 * 它能判的：正面读（fact / or / and）。它判不了的：嵌套在 not 里的（那是护栏）。
 */
import { readFileSync, readdirSync } from 'node:fs'

const problems = []
const fail = m => { problems.push(m); console.error('✗ ' + m) }

const files = readdirSync('content/parts').filter(x => x.endsWith('.json'))
const writes = new Map()
for (const f of files) {
  let j
  try { j = JSON.parse(readFileSync('content/parts/' + f, 'utf8')) } catch { continue }
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk)
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o.changes)) {
      const isEnd = o.changes.some(c => c.ending)
      for (const c of o.changes) if (c.now) {
        if (!writes.has(c.now)) writes.set(c.now, [])
        writes.get(c.now).push(isEnd)
      }
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v)
  }
  walk(j)
}
const endingOnly = new Set()
for (const [k, arr] of writes) if (arr.every(Boolean)) endingOnly.add(k)
if (!endingOnly.size) fail('一个结局专属 fact 都没扫到（未跑，不算通过）')

let scanned = 0
const bad = []
for (const f of files) {
  let j
  try { j = JSON.parse(readFileSync('content/parts/' + f, 'utf8')) } catch { continue }
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk)
    if (!o || typeof o !== 'object') return
    const isEnd = Array.isArray(o.changes) && o.changes.some(c => c.ending)
    if (o.shown_when && !isEnd) {
      scanned++
      // 只看正面读：递归，遇到 not 就跳过那一支
      const positive = n => {
        if (Array.isArray(n)) return n.flatMap(positive)
        if (!n || typeof n !== 'object') return []
        if (n.not) return []
        if (n.fact && endingOnly.has(n.fact)) return [n.fact]
        return Object.values(n).flatMap(v => (v && typeof v === 'object') ? positive(v) : [])
      }
      for (const k of positive(o.shown_when)) bad.push(f + '/' + (o.id ?? '?') + ' 正面读 ' + k)
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v)
  }
  walk(j)
}
for (const b of bad) fail('进行中的选项正面读了结局专属 fact（永远不成立）：' + b)
if (!bad.length) console.log('✓ 结局专属 fact ' + endingOnly.size + ' 个（' + [...endingOnly].join('/') + '），扫了 ' + scanned + ' 个进行中的带条件选项 —— 没有一个是正面读它们的')
console.log('【守不住】否定读（not）是护栏，这一条有意放过；而它判不了「同一个 fact 的两个写者都是结局、而另一处也用 not 读」那种迂回')

if (problems.length) {
  console.log('✗ 本检查未通过：失败 ' + problems.length + ' 条')
  process.exitCode = 1
  throw new Error('断言失败 ' + problems.length + ' 条')
}
console.log('a1 结局专属 fact 检查通过。')
