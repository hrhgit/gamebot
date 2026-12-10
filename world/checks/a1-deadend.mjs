/*
 * a1 结构死结检查：一个带 shown_when 的对象，它的条件是否【整体不可满足】。
 *
 * 判据（a4 那套，它错了七次才定下来）：
 *   把条件树展开成 DNF（合取范式转析取范式）→ 得到若干「组」，每组是一串原子。
 *   一组不可满足 = 组里同时有 X 和 ¬X。
 *   死结 = 【所有组】都不可满足。
 *   「有一组含 X ∧ ¬X」是正常的 —— 那只是不会走的那条路。
 *
 * 我第一版自己写错过两处，都写在下面的自测里当反例：
 *   ① has / present / compare 都归成同一个 'other' → 多个「其他」原子互相判成矛盾 → 误报 1 处（a1-ferryman 的 hoop）
 *   ② 正向存 '#key'、反向存 '!key'，而比较时都剥了前缀却只剥了 '!' → 永远比不中 → 该报的红全没报
 * 所以这个文件里第一条断言是自测，而且四个样例必须两边都有。
 *
 * 它能判的：逻辑可满足性。它判不了的：起点覆盖里走不走得到（那是 a1-unreachable 那类，要实走）。
 */
import { readFileSync, readdirSync } from 'node:fs'

const problems = []
const fail = m => { problems.push(m); console.error('✗ ' + m) }

// ---------- 原子与 DNF ----------
function atomKey(n) {
  if (!n || typeof n !== 'object') return 'other:' + JSON.stringify(n)
  if (n.fact) return 'fact:' + n.fact
  if (n.knows) return 'knows:' + n.knows
  if (n.has) return 'has:' + n.has
  if (n.present !== undefined) return 'present:' + JSON.stringify(n.present)
  if (n.compare) return 'cmp:' + JSON.stringify(n)
  return 'other:' + JSON.stringify(n).slice(0, 80)
}
function dnf(node, cap = 300) {
  if (!node || typeof node !== 'object') return [[]]
  if (Array.isArray(node.and)) {
    let acc = [[]]
    for (const c of node.and) {
      const sub = dnf(c, cap); const next = []
      for (const a of acc) for (const b of sub) next.push([...a, ...b])
      acc = next
      if (acc.length > cap) return acc.slice(0, cap)
    }
    return acc
  }
  if (Array.isArray(node.or)) {
    const out = []
    for (const c of node.or) for (const g of dnf(c, cap)) out.push(g)
    return out.slice(0, cap)
  }
  if (node.not) return [['!' + atomKey(node.not)]]
  return [['#' + atomKey(node)]]
}
function groupBad(g) {
  const pos = new Set(), neg = new Set()
  for (const a of g) {
    if (a.startsWith('!')) neg.add(a.slice(1))
    else if (a.startsWith('#')) pos.add(a.slice(1))
  }
  for (const p of pos) if (neg.has(p)) return true
  return false
}
const isDeadEnd = w => { const gs = dnf(w); return gs.length > 0 && gs.every(groupBad) }

// ---------- 自测：四个样例，两边都要有 ----------
const SELF = [
  ['同一棵树里 X ∧ ¬X（该报）', { and: [{ fact: 'a' }, { not: { fact: 'r' } }, { fact: 'r' }] }, true],
  ['修好以后（不该报）', { and: [{ fact: 'a' }, { fact: 'r' }] }, false],
  ['一条 or 分支死、一条活（不该报）', { and: [{ or: [{ fact: 'A' }, { fact: 'B' }] }, { or: [{ not: { fact: 'A' } }, { fact: 'C' }] }] }, false],
  ['所有分支都死（该报）', { or: [{ and: [{ fact: 'A' }, { not: { fact: 'A' } }] }, { and: [{ fact: 'B' }, { not: { fact: 'B' } }] }] }, true],
  ['has 与 present 不是同一个原子（不该报）', { and: [{ has: 'item:x', of: 'player' }, { present: 'item:x' }] }, false],
]
let selfBad = 0
for (const [name, w, want] of SELF) {
  const got = isDeadEnd(w)
  if (got !== want) { selfBad++; fail('自测不对：' + name + ' → ' + got + '（期望 ' + want + '）') }
}
if (!selfBad) console.log('✓ 自测 5 条全对（含我写错过的两个反例：has/present 归成一类、正反前缀不一致）')

// ---------- 扫 ----------
let checked = 0
const dead = []
const files = readdirSync('content/parts').filter(x => x.endsWith('.json'))
for (const f of files) {
  let j
  try { j = JSON.parse(readFileSync('content/parts/' + f, 'utf8')) } catch { continue }
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk)
    if (!o || typeof o !== 'object') return
    if (o.id && o.shown_when) {
      checked++
      if (isDeadEnd(o.shown_when)) dead.push(f + '/' + o.id)
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v)
  }
  walk(j)
}
if (!checked) fail('一个条件都没扫到（未跑，不算通过）')
for (const d of dead.slice(0, 10)) fail('结构死结：' + d + '（条件的所有分支都不可满足）')
if (!dead.length) console.log('✓ 结构死结 0 处：扫了 ' + files.length + ' 个分件里的 ' + checked + ' 个带条件的对象 —— 没有一个条件的【所有分支】都不可满足')

// ---------- 第二族：有 outcomes 但没有 check ----------
// 引擎 simulation.mjs:347 是 `if (roll)` —— 只有带 check 才有 roll，才会去 row.outcomes[outcome]。
// 没有 check，outcome 永远 undefined，那些档位正文永远选不中。
// 这一族和上面的死结不同：那是「条件永不成立」，这是「引擎永远不选」；两者都表现为「那段正文从不出现」。
const orphanTiers = []
for (const f of files) {
  let j2
  try { j2 = JSON.parse(readFileSync('content/parts/' + f, 'utf8')) } catch { continue }
  const walk2 = o => {
    if (Array.isArray(o)) return o.forEach(walk2)
    if (!o || typeof o !== 'object') return
    if (o.id && o.outcomes && Object.keys(o.outcomes).length && !o.check) orphanTiers.push(f + '/' + o.id + '（' + Object.keys(o.outcomes).length + ' 档）')
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk2(v)
  }
  walk2(j2)
}
for (const t of orphanTiers) fail('有 outcomes 但没有 check（引擎永远不选那些档）：' + t)
if (!orphanTiers.length) console.log('✓ 有 outcomes 但没有 check 的选项 0 处 —— 没有「写了档位、而引擎永远不选」的内容')
console.log('【守不住】这一条只判逻辑可满足性，不判起点覆盖里走不走得到；后者要实走（见 records/notes/a1-unreachable.md）')

if (problems.length) {
  console.log('✗ 本检查未通过：失败 ' + problems.length + ' 条')
  process.exitCode = 1
  throw new Error('断言失败 ' + problems.length + ' 条')
}
console.log('a1 结构死结检查通过。')
