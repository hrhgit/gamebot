/*
 * a1 的键：抓「静默失效」那一类。
 * 把「知识」当「事实」读（或反过来），不会报错、不会红，只是那一项永远不出现。
 *
 * 做法：扫全库的 now/set（加 world.json 的 initial.facts）当写出者，扫全库的 learn 当知识集，
 * 再拿 fact 读去比。命中「是知识、又没人写成事实」的，我的五个分件判红；别人的只报清单不红。
 */
import { readFileSync, readdirSync } from 'node:fs'

// 任何退出路径都打一句结论：失败时可能 assert 抛错，栈打到 stderr 后整个进程退出——
// 那是「不走末行」不是「末行走 else」，所以写在末行的总结在失败时永远不会执行。
// exit 事件是唯一一个「不管怎么退出都会跑」的地方（a3 的写法）。
// 用 stderr：stdout 在 process.exit 时可能丢缓冲（a21 实测），stderr 无缓冲。
// __verdictPrinted 让「已经手动打过」的分支不重复打（a17 那个插反的坑）。
let __verdictPrinted = false
let __anchorBroken = false
process.on('exit', code => { if (code !== 0 && !__verdictPrinted) console.error('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / AssertionError 是真的，别把这一屏读成通过') })
// 自锚①：守住「尾部被截断」这一类。
// 理由：截断砍的是尾部，写在末尾的锚正好是被砍掉的那一段——所以这一段必须在文件开头。
// 余量「小于最小可砍单元（一整节）」才有意义：等于或大于它，砍掉整节仍然绿。
// 所以这条锚会自己看着自己——行数长了、余量追上了最小一节，它会自己报出建议下限。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const rows = own.split('\n')
  const bytes = Buffer.byteLength(own, 'utf8')
  const FLOOR = 68 // 承诺值；只在整节增删时改这一个数
  if (rows.length < FLOOR) { const __gap = FLOOR - rows.length
  console.error('✗ 自锚①：本文件只剩 ' + rows.length + ' 行 / ' + bytes + ' 字节（下限 ' + FLOOR + ' 行，差 ' + __gap + ' 行）。' + (__gap <= 30 ? '差额很小 → 更像我把下限调高了/删过几行：把 FLOOR 调到 ' + rows.length + ' （= 现在的行数；条件是 < FLOOR，所以填现在的行数就够）' : '差额很大 → 更像文件被截断：先恢复，别动 FLOOR')); __anchorBroken = true; process.exitCode = 1 }
  const marks = []
  rows.forEach((line, i) => { if (line.startsWith('// --- ')) marks.push(i) })
  if (marks.length >= 2) {
    const gaps = []
    for (let k = 1; k < marks.length; k++) gaps.push(marks[k] - marks[k - 1])
    gaps.push(rows.length - marks.at(-1))
    // 只算「真的有正文」的那一段：间隙 >= 3。标题紧挨标题的是排版，不是一节。
    const real = gaps.filter(gap => gap >= 3)
    const smallest = real.length ? Math.min(...real) : null
    const margin = rows.length - FLOOR
    if (smallest !== null && margin >= smallest) {
      console.error('✗ 自锚①已失效：余量 ' + margin + ' 行 ≥ 最小的一节 ' + smallest + ' 行——砍掉一整节仍然绿。请把 FLOOR 提到 ' + (rows.length - smallest + 1))
      console.error('✗ 本检查未通过：自锚失效——余量追上了最小的一节，锚不能再证明「砍掉一节会红」。原因只可能是下限过期（不是文件被截断，文件此行数正常），按上面给的数把 FLOOR 调高')
      process.exit(1)
    }
  }
}

const fail = m => { console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => console.log('✓ ' + m)
const mine = new Set(['a1-ferryman', 'a1-silver', 'a1-castle', 'a1-queen', 'a1-ending'])
// 允许用第一个参数换扫描目录——用来「造一份故意犯规的副本」验这张表会不会看（副本不要放进 content/parts）。
const dir = process.argv[2] ? new URL(process.argv[2], import.meta.url) : new URL('../content/parts/', import.meta.url)
const names = readdirSync(dir).filter(f => f.endsWith('.json'))

const writers = new Set()
const learners = new Set()
const world = JSON.parse(readFileSync(new URL('../content/world.json', import.meta.url), 'utf8'))
for (const fact of world.initial?.facts ?? []) writers.add(fact)
for (const row of world.places ?? []) if (row.recovery) writers.add('__place:' + row.id)

const factsRead = new Map()
const walk = (node, part) => {
  if (!node || typeof node !== 'object') return
  for (const [k, v] of Object.entries(node)) {
    if ((k === 'now' || k === 'set') && typeof v === 'string') writers.add(v.replace(/^not /, ''))
    else if (k === 'learn' && typeof v === 'string') learners.add(v)
    else if (k === 'fact' && typeof v === 'string') {
      if (!factsRead.has(v)) factsRead.set(v, new Set())
      factsRead.get(v).add(part)
    }
    if (v && typeof v === 'object') walk(v, part)
  }
}
let parsed = 0
let skipped = 0
// 读不出来的要【报出来】，不能只 skipped++（a18 那一类：分母悄悄变小、屏幕不说）。
// 实测过一次：a6-field.json 正在被别人改，我这一跑读到半截 → 某个键看起来「读了没人写」。
// 那不是内容问题，是【我读的时候文件不是完整的一份】—— 而我原来的写法把它算成了孤儿键。
const unreadable = []
for (const f of names) {
  const part = f.replace(/\.json$/, '')
  try { walk(JSON.parse(readFileSync(new URL(f, dir), 'utf8')), part); parsed++ }
  catch (error) { skipped++; unreadable.push(f + '（' + String(error.message).slice(0, 50) + '）') }
}
if (unreadable.length) {
  console.error('✗ ' + unreadable.length + ' 个分件读不出来 —— 这一屏不是「干净」，是「没判全」：' + unreadable.slice(0, 3).join('、'))
  console.error('  （别人此刻可能正在写它；等它写完再跑，别把这一跑的孤儿键结论当真）')
  fail('分件读不全：' + unreadable.length + ' 个解析失败（' + unreadable.slice(0, 2).join('、') + '）')
}
// content/world.json 也是引擎的输入源（engine/data.mjs 的 sources 第一项）——它不扫，分母就自己划窄了。
// 同一个错今晚全队犯了六次，六次都漏这一处。
let worldScanned = false
if (!process.argv[2]) {
  try { walk(world, 'world'); parsed++; worldScanned = true } catch (e) { fail('content/world.json 读不进来：' + e.message.slice(0, 60)) }
}

const mismatched = [...factsRead].filter(([key]) => !writers.has(key) && learners.has(key))
const mineBad = mismatched.filter(([, parts]) => [...parts].some(p => mine.has(p)))
const othersBad = mismatched.filter(([, parts]) => ![...parts].some(p => mine.has(p)))

for (const [key, parts] of mineBad) fail('我的分件把「' + key + '」当事实读，但它只在 learn 里（' + [...parts].join(', ') + '）')
if (!parsed) { fail('一个分件都没读成（未跑，不算通过）——扫的目录是 ' + dir.pathname + '，如果这是 --only 之类的匹配失败，那个 0 不是干净，是没扫'); }
else if (!factsRead.size) { fail('扫到 ' + parsed + ' 个分件，却一个 fact 读取都没找到（未跑，不算通过）——分母为 0 时下面那句「没有把知识当事实读的地方」是空话') }
else if (!writers.size) { fail('写过的事实集合是空的（未跑，不算通过）——永真闸的分母为 0') }
else if (!mineBad.length) ok('扫了 ' + parsed + ' 个文件 = content/parts/*.json' + (worldScanned ? ' + content/world.json' : '（换过目录，不含 world.json）') + '（跳过 ' + skipped + ' 个解析失败）、' + factsRead.size + ' 个 fact 读取（递归整棵对象找 fact/now/set/learn，不枚举字段）→ 我的五个分件没有把知识当事实读的地方')

// 永真的闸：now 写过、learn 从没写过、却用 not knows 守它 —— 三条同时成立才是 bug。
const knowsGuarded = new Map()
const collectGuards = node => {
  if (Array.isArray(node)) return node.forEach(collectGuards)
  if (!node || typeof node !== 'object') return
  const s = JSON.stringify(node.shown_when ?? {})
  for (const m of s.matchAll(/"knows":\s*"([a-z_0-9:]+)"/g)) if (!knowsGuarded.has(m[1])) knowsGuarded.set(m[1], node.id ?? '?')
  for (const v of Object.values(node)) if (v && typeof v === 'object') collectGuards(v)
}
for (const f of names) { try { collectGuards(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))) } catch {} }
const taughtOnce = new Set()
const collectLearns = node => {
  if (Array.isArray(node)) return node.forEach(collectLearns)
  if (!node || typeof node !== 'object') return
  for (const c of (node.changes ?? [])) if (typeof c.learn === 'string') taughtOnce.add(c.learn)
  for (const v of Object.values(node)) if (v && typeof v === 'object') collectLearns(v)
}
for (const f of names) { try { collectLearns(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))) } catch {} }
const alwaysTrue = [...knowsGuarded.keys()].filter(k => writers.has(k) && !taughtOnce.has(k))
if (alwaysTrue.length) fail('永真的闸（now 写过、learn 从没写过、却用 not knows 守）：' + alwaysTrue.map(k => k + '（守于 ' + knowsGuarded.get(k) + '）').join('; '))
else if (!knowsGuarded.size) fail('not knows 守卫是空的（未跑，不算通过）——这一向没有可判对象，上面那句「为空」是空话')
else ok('永真的闸：写过 ' + writers.size + ' 个事实、learn 过 ' + taughtOnce.size + ' 个名字、not knows 守 ' + knowsGuarded.size + ' 个，三条同时成立的为空')

// 反向：learn 写过、now 从没写过、却用 not fact 守它 —— 同样永真。
const factGuarded = new Map()
const collectFactGuards = node => {
  if (Array.isArray(node)) return node.forEach(collectFactGuards)
  if (!node || typeof node !== 'object') return
  const s = JSON.stringify(node.shown_when ?? {})
  for (const m of s.matchAll(/"not":\s*\{\s*"fact":\s*"([a-z_0-9:]+)"/g)) if (!factGuarded.has(m[1])) factGuarded.set(m[1], node.id ?? '?')
  for (const v of Object.values(node)) if (v && typeof v === 'object') collectFactGuards(v)
}
for (const f of names) { try { collectFactGuards(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))) } catch {} }
const reverseTrue = [...factGuarded.keys()].filter(k => taughtOnce.has(k) && !writers.has(k))
if (reverseTrue.length) fail('永真的闸（反向：learn 写过、now 从没写、却用 not fact 守）：' + reverseTrue.map(k => k + '（守于 ' + factGuarded.get(k) + '）').join('; '))
else if (!factGuarded.size) fail('not fact 守卫是空的（未跑，不算通过）——第二向没有可判对象')
else ok('永真的闸（第二向）：learn 过 ' + taughtOnce.size + ' 个名字、now 写过 ' + writers.size + ' 个事实、not fact 守 ' + factGuarded.size + ' 个，反向同时成立的为空')

const orphans = [...factsRead].filter(([key]) => !writers.has(key) && !learners.has(key))

// 候选器的分工（a16 的形态）：没有否决权，但每次必须在屏幕上出现一个数，而且说清「扫了什么、按什么判」。
// 它只有第三档（脚本判不了「那一项出现时玩家是否已经认识它」），所以另记一条基线：数涨了要人看。
const ORPHAN_BASELINE = 0 // 承诺值；涨了就要人看一遍
const ORPHAN_CRITERION = '有读、没有 now 写、也没有 learn 写；区间 = 全部被读的键（' + factsRead.size + ' 个，不分长短、不分来源文件）；第三档（那一项出现时玩家是否已经认识它）扫不了'
if (orphans.length > ORPHAN_BASELINE) {
  fail('读了却没人写的键涨了：' + orphans.length + ' > 基线 ' + ORPHAN_BASELINE + '（' + orphans.map(([k]) => k).slice(0, 8).join('、') + '）——这一条脚本判不了好坏，但数目变了要人看一眼')
}
// 「命中 0」要说明它是哪一种 0（a17 的四种证词）：这里分母是 1696 个被读的键 ——
// 它碰到了 1696 次、0 次越界，所以是②「碰到了 N 次都对」，不是①「碰不到」。
console.log('· 孤儿键（候选器，不计入断言数、不影响 exit code）：扫了 ' + factsRead.size + ' 个被读的键，命中 ' + orphans.length + ' 个「读了却没人写」；判据是' + ORPHAN_CRITERION + '；【乘法式：两侧都写出来】' + factsRead.size + ' 个被读的键 × 「每个都该有写入者」= ' + factsRead.size + ' 次命中机会；其中 ' + [...factsRead.keys()].filter(k => writers.has(k)).length + ' 个在 writers 里真的有人置真（这个数来自独立集合）；' + orphans.length + ' 个没有 → 这个 0 是②「碰到了 ' + factsRead.size + ' 次、越界 0 次」，不是①「碰不到」')
if (othersBad.length) console.log('问题（别人的分件，不判红只提醒）：' + othersBad.map(([k, p]) => k + '（' + [...p].join(',') + '）').join('；'))