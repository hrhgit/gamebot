import { readFileSync, readdirSync } from 'node:fs'
/*
 * 「永真的闸」——四向都读（a24/a18/a1/a20/a16/a17 定版）
 *
 * 判据：一个判据如果讲的是「两栏对不对得上」，它的实现必须两栏都读。
 *   - 读只读一栏       → 假阳性
 *   - 控制流只走一栏   → 第二向永远跑不到（所以这里每向独立 if，不用 else if）
 *   - 不排「桥」       → 既 now 又 learn 的键，两边都合法，每支器会在同一批桥上各假报一次
 *
 * 桥：同时写 now 和 learn 的键。凡是对两栏求交/求差的器，都必须先排桥。
 */
const DIR = process.argv[2] || 'content/parts'
const files = readdirSync(DIR).filter(f => /^a2(-|\.)/.test(f))
const facts = new Set()      // now 写过
const learned = new Set()    // learn 写过
const knowsGuards = []       // not knows 守的
const notFactGuards = []     // not fact 守的
const factReads = []         // 按 fact 读的
const walk = (o) => {
  if (Array.isArray(o)) return o.forEach(walk)
  if (!o || typeof o !== 'object') return
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === 'string') {
      if (k === 'now' && !v.startsWith('not ')) facts.add(v)
      if (k === 'learn') learned.add(v)
      if (k === 'knows') knowsGuards.push(v)
      if (k === 'fact') factReads.push(v)
    }
    if (k === 'not' && v && typeof v === 'object') {
      if (typeof v.knows === 'string') knowsGuards.push(v.knows)
      if (typeof v.fact === 'string') notFactGuards.push(v.fact)
    }
    walk(v)
  }
}
for (const f of files) walk(JSON.parse(readFileSync(DIR + '/' + f, 'utf8')))
const bridge = [...facts].filter(k => learned.has(k))

// ① now 写过、learn 没写过、有人 not knows 守 → 闸会永真
const d1 = knowsGuards.filter(k => facts.has(k) && !learned.has(k))
for (const k of d1) console.log('✗ [①] 写过 fact 却用 not knows 守（闸会永真）:: ' + k)

// ② learn 写过、now 没写过、有人 not fact 守 → 闸会永真
const d2 = notFactGuards.filter(k => learned.has(k) && !facts.has(k))
for (const k of d2) console.log('✗ [②] 写过 learn 却用 not fact 守（闸会永真）:: ' + k)

// ③ learn 过、now 没写过、却被当 fact 读 → 读不到
const d3 = factReads.filter(k => learned.has(k) && !facts.has(k))
for (const k of d3) console.log('✗ [③] learn 过的名字被当 fact 读（读不到）:: ' + k)

// ④ now 写过、learn 没写过、却被当 knows 读 → 读不到
const d4 = knowsGuards.filter(k => facts.has(k) && !learned.has(k))
for (const k of d4) console.log('✗ [④] 只写过 fact 却被当 knows 读（读不到）:: ' + k)

console.log('覆盖闸：写过的事实 ' + facts.size + ' / learn ' + learned.size + ' / 桥 ' + bridge.length + '（四向写的是差，桥天然落在集合外——bridge 只用于抬头，不参与判断）')
console.log('        可判对象：① ' + knowsGuards.filter(k => facts.has(k) || learnGuarded(k)).length + ' 个 not knows 守卫 / ② ' + notFactGuards.length + ' 个 not fact 守卫 / ③④ ' + factReads.length + ' 个 fact 读取')
if (!notFactGuards.length) console.log('        ⚠ [②] 可判对象 0 个（这片没有 not fact 守卫）——这一向未覆盖，不算通过')
const total = d1.length + d2.length + d3.length + d4.length
console.log('问题 ' + total + ' 处')
process.exitCode = total ? 1 : 0
function learnGuarded(k) { return learned.has(k) }
