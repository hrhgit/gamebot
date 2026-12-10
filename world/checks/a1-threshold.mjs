/*
 * a1 数值门槛检查：一个 compare >= N 的条件，全库能不能把那个数加到 N。
 *
 * 起因：我这一夜连续六次把「没走过」误判成「走不到」，而其中两次的具体错法是
 * 「只在自己那五个分件里数正项」。我用这个判据手工救回了两条：
 *   offer_seal_after_exposed（seal_offered 有两个写者，我只看了一个）
 *   ask_seville_why_not（trust 的 +2 在 a10-granary 的 promise_hold 里）
 * 所以把它写成检查 —— 判据是【全库】，不是我的分件。
 *
 * 它能判的：门槛比全库可加到的上限还高（那一定不可达）。
 * 它判不了的：上限够、但两条路互斥所以叠不起来（那是组合问题，要实走）。
 * 而「没正项」是一类特殊情形：那个数只有减项，永远不可能 >= 1。
 */
import { readFileSync, readdirSync } from 'node:fs'

const problems = []
const fail = m => { problems.push(m); console.error('✗ ' + m) }

const files = readdirSync('content/parts').filter(x => x.endsWith('.json'))
const pos = new Map(), neg = new Map(), writers = new Map()
for (const f of files) {
  let j
  try { j = JSON.parse(readFileSync('content/parts/' + f, 'utf8')) } catch { continue }
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk)
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o.changes)) for (const c of o.changes) {
      if (c.add && typeof c.by === 'number') {
        const k = c.add + ':' + (c.of ?? 'player')
        const m = c.by > 0 ? pos : neg
        m.set(k, (m.get(k) ?? 0) + Math.abs(c.by))
        if (!writers.has(k)) writers.set(k, [])
        writers.get(k).push(f + '/' + (o.id ?? '?') + ' ' + (c.by > 0 ? '+' : '') + c.by)
      }
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v)
  }
  walk(j)
}

// 我这五个分件里所有 compare >= N
const mine = ['a1-castle', 'a1-ferryman', 'a1-silver', 'a1-queen', 'a1-ending']
const thresholds = new Map()
for (const p of mine) {
  const j = JSON.parse(readFileSync('content/parts/' + p + '.json', 'utf8'))
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk)
    if (!o || typeof o !== 'object') return
    if (o.compare && o.op === '>=' && typeof o.to === 'number' && o.to > 0) {
      const k = o.compare + ':' + o.of
      if (!thresholds.has(k)) thresholds.set(k, new Set())
      thresholds.get(k).add(o.to)
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v)
  }
  walk(j)
}

if (!thresholds.size) fail('一个数值门槛都没扫到（未跑，不算通过）')

// 引擎自己写的数（内容层从不 add）—— 这一族不是「内容缺失」，检查要有意放过。
// 现在只有一个：collapse 由 engine/simulation.mjs:162 在 health <= 0 时 +1，
// 而内容层一个 add 都没有。所以「全库正项 0」在这里是【正确的事实】，不是缺陷。
// 而它是否真的到得了，是「伤害够不够」的问题（我实测：全库单次伤害分散在 25 个分件、可重复只有 -2，
// 正常走法到不了 0）—— 那种要实走，不是这条判据。
const ENGINE_WRITTEN = new Set(['collapse:player'])
for (const k of ENGINE_WRITTEN) {
  if ((pos.get(k) ?? 0) > 0) fail('以为 ' + k + ' 只由引擎写，而内容层也有 add —— 这条例外该撤了')
}
let bad = 0
for (const [k, ts] of thresholds) {
  const cap = pos.get(k) ?? 0
  const floor = neg.get(k) ?? 0
  if (ENGINE_WRITTEN.has(k)) continue
  for (const t of ts) {
    if (cap >= t) continue
    bad++
    const ws = (writers.get(k) ?? []).join('；') || '（全库没有任何 add）'
    fail('门槛够不到：' + k + ' >= ' + t + '，而全库只能加到 +' + cap + '（减项 -' + floor + '）。写者：' + ws)
  }
}
if (!bad) console.log('✓ 数值门槛 ' + thresholds.size + ' 个、共 ' + [...thresholds.values()].reduce((s, x) => s + x.size, 0) + ' 条，全库上限都够（扫了 ' + files.length + ' 个分件的全部 add）')
console.log('【守不住】这一条只判「上限够不够」，不判「两条路能不能叠起来」—— 后者要实走（`offer_seal_after_exposed` 那种）')

if (problems.length) {
  console.log('✗ 本检查未通过：失败 ' + problems.length + ' 条')
  process.exitCode = 1
  throw new Error('断言失败 ' + problems.length + ' 条')
}
console.log('a1 数值门槛检查通过。')
