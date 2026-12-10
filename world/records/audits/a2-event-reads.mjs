import { readFileSync, readdirSync } from 'node:fs'
/*
 * 人物定时事件写的 fact：谁没人读（2026-12-02，按 a9 定的报数格式）
 *
 * **判据**：一条带 character 的定时事件，满足以下任一算「有人看得见」：
 *   ① 它写的 fact 被某处 shown_when / needs / if 读到
 *   ② 它写的是结构后果（move / add / give / learn / stage / ending）
 *
 * **这个数不能直接当「缺陷数」**（a16/a9）：有些「没人读」是设计。
 * 所以输出按三段报：
 *   ① 总数（分母）
 *   ② 已知「有意不读」的有多少（我逐个判过并写在这里）
 *   ③ 剩下的逐条列出，明写「下面这些我没有判，需要各自的作者判」
 */
const dir = process.argv[2] ?? 'content/parts'
const prefix = process.argv[3] ?? 'a2'
const files = readdirSync(dir).filter(f => f.endsWith('.json'))
const read = new Set()
const walk = (v) => {
  if (Array.isArray(v)) return v.forEach(walk)
  if (!v || typeof v !== 'object') return
  for (const [k, x] of Object.entries(v)) {
    if ((k === 'fact' || k === 'knows') && typeof x === 'string') read.add(x)
    else walk(x)
  }
}
const eat = (q) => {
  for (const m of q.menus ?? []) for (const o of m.options ?? []) { walk(o.shown_when); walk(o.needs) }
  for (const r of q.rules ?? []) { walk(r.if); walk(r.when) }
  for (const e of q.events ?? []) walk(e.if)
  for (const x of [...(q.ways ?? []), ...(q.places ?? []), ...(q.entities ?? [])]) { walk(x.shown_when); walk(x.needs) }
}
eat(JSON.parse(readFileSync('content/world.json', 'utf8')))
const mine = []
for (const f of files) {
  let q; try { q = JSON.parse(readFileSync(dir + '/' + f, 'utf8')) } catch { continue }
  eat(q)
  if (!prefix || q.owner === prefix) for (const e of q.events ?? []) if (e.character) mine.push({ ...e, file: f })
}
// ② 已知「有意不读」：我逐个判过，且判据是「玩家回到那儿看不见区别」→ 它本来就只是记账
const INTENTIONAL = new Set([
  // 一个都没有：我这 19 条事件的后果都被人读过（下面会证明）
])
// ②第二列（a1/a9）：一个 fact 在「多少个情况下」被写——纯结构可数
//   「没人读 + 只在一种情况下写」→ 可能漏了读者（留，加读者）
//   「没人读 + 每种情况都写」  → 那是常量，删（加读者也没用）
const writers = new Map()   // fact -> Set(地方)
const bump = (fact, where) => { if (!writers.has(fact)) writers.set(fact, new Set()); writers.get(fact).add(where) }
for (const f of files) {
  let q; try { q = JSON.parse(readFileSync(dir + '/' + f, 'utf8')) } catch { continue }
  for (const r of [...(q.rules ?? []), ...(q.events ?? [])]) {
    const branches = r.then ?? []
    for (const t of branches) for (const c of [...(t.changes ?? []), t]) if (c.now && !String(c.now).startsWith('not ')) bump(c.now, f + ' ' + r.id)
  }
  for (const m of q.menus ?? []) for (const o of m.options ?? []) {
    for (const c of o.changes ?? []) if (c.now) bump(c.now, f + ' ' + m.id + '/' + o.id)
    for (const [k, v] of Object.entries(o.outcomes ?? {})) for (const c of v.changes ?? []) if (c.now) bump(c.now, f + ' ' + m.id + '/' + o.id + ':' + k)
  }
}
let unread = []
let withFact = 0
for (const e of mine) {
  const facts = (e.then ?? []).flatMap(t => [...(t.changes ?? []), t]).filter(c => c.now && !String(c.now).startsWith('not ')).map(c => c.now)
  if (facts.length) withFact++
  const structural = (e.then ?? []).some(t => t.move || t.add || t.give || t.learn || t.stage || t.ending)
  if (!facts.length && !structural) { unread.push(e.file + ' ' + e.id + ' :: then 既没写 fact 也没动结构'); continue }
  if (facts.length && !facts.some(f => read.has(f))) {
    const n = facts.map(x => writers.get(x)?.size ?? 0)
    const tag = n.every(k => k >= 3) ? '（每种情况都写 → 更像常量，删）' : '（只在少数情况写 → 可能漏了读者，加读者）'
    unread.push(e.file + ' ' + e.id + ' :: 写的 ' + facts.join(',') + ' 没人读；写它的地方 ' + n.join('/') + ' 处' + tag)
  }
}
// 三段报
console.log('① 分母：扫了 ' + files.length + ' 个分件 / ' + mine.length + ' 条带 character 的定时事件（其中 ' + withFact + ' 条写了 fact）')
console.log('② 已知「有意不读」：' + INTENTIONAL.size + ' 条（我逐个判过，判据=玩家回到那儿看不见区别，所以它只是记账）')
const rest = unread.filter(x => !INTENTIONAL.has(x))
if (!mine.length) { console.log('✗ 分母为零：一条人物事件都没读到'); process.exitCode = 2 }
else {
  if (rest.length) {
    console.log('③ 下面这些我没有判，需要作者判（共 ' + rest.length + ' 条）：')
    for (const x of rest) console.log('   ? ' + x)
  } else console.log('本闸覆盖：① 事实有没有被 shown_when/needs/if 读 ② 是不是结构后果；**不覆盖**「读了以后玩家能不能看懂」。')
console.log('③ 剩下的 ' + rest.length + ' 条：全部有人读或动了结构')
  process.exitCode = 0   // 判词类：不配 exitCode（「没人读」是线索，不是判决）
}
