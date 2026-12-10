/*
 * a27 · 自查：本分件里「写的键」与「读的形状」对不对得上（a18 那条 ④）
 *   learn + kind:thing  → 必须用 {knows: X, kind: "thing"} 读
 *   now                 → 必须用 {fact: X} 读
 * 反过来（learn 写的用 fact 读 / now 写的用 knows 读）就是「永假」：那一项一次都不会出现。
 */
import { readFileSync } from 'node:fs'
const part = JSON.parse(readFileSync('content/parts/a27-lake-north.json', 'utf8'))
const learnThings = new Set(), learnNames = new Set(), facts = new Set()
const walk = (n, cb) => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach(x => walk(x, cb)); return }; cb(n); Object.values(n).forEach(x => walk(x, cb)) }
for (const m of part.menus ?? []) for (const o of m.options ?? []) {
  const scan = row => {
    for (const c of row.changes ?? []) {
      if (typeof c.learn === 'string') (c.kind === 'thing' ? learnThings : learnNames).add(c.learn)
      if (typeof c.now === 'string') facts.add(c.now.replace(/^not /, ''))
    }
    for (const sub of row.options ?? []) scan(sub)
  }
  scan(o)
}
const reads = []
walk(part.menus, n => {
  if (typeof n.knows === 'string') reads.push({ key: n.knows, kind: n.kind ?? 'name' })
  if (typeof n.fact === 'string') reads.push({ key: n.fact, kind: 'fact' })
})
let bad = 0
for (const r of reads) {
  if (r.kind === 'fact' && learnThings.has(r.key)) { console.log('✗ 永假：' + r.key + ' 是 learn(kind:thing) 写的，却用 {fact} 读'); bad++ }
  if (r.kind === 'thing' && facts.has(r.key) && !learnThings.has(r.key)) { console.log('✗ 永假：' + r.key + ' 是 now 写的，却用 {knows, kind:thing} 读'); bad++ }
}
console.log('本分件：learn(thing) ' + learnThings.size + ' 个 / learn(name) ' + learnNames.size + ' 个 / now ' + facts.size + ' 个 / 读取点 ' + reads.length + ' 处')
console.log(bad ? '✗ 错配 ' + bad + ' 处' : '✓ 写与读的形状全部对得上（0 处永假）')
process.exitCode = bad ? 1 : 0
