/*
 * a1 的台词解析：rules/events 里每一句 say 在载入时就被解析，一处语法错会让任何一局的第一步都崩。
 * 用 `{variables: true}` 解析（规则里的 say 允许 $self / $speaker）。
 */
import fs, { readFileSync } from 'node:fs'
import * as grammar from '../grammar/parse.mjs'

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
  const FLOOR = 40 // 承诺值；只在整节增删时改这一个数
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

const files = ['a1-ferryman', 'a1-silver', 'a1-castle', 'a1-queen', 'a1-ending']
const base = JSON.parse(fs.readFileSync(new URL('../grammar/base.json', import.meta.url), 'utf8'))
let bad = 0
for (const name of files) {
  const part = JSON.parse(fs.readFileSync(new URL('../content/parts/' + name + '.json', import.meta.url), 'utf8'))
  for (const row of [...(part.rules ?? []), ...(part.events ?? [])]) {
    for (const t of row.then ?? []) {
      const say = t.say
      if (typeof say !== 'string' || !say.trim().startsWith('{')) continue
      try { grammar.parse(say, base, { variables: true }) } catch (error) {
        bad++
        console.error('✗ ' + name + ' · ' + row.id + ' 的 say：' + say + ' → ' + error.message)
      }
    }
  }
}
// 绿的时候也要报数（a9 那条：三种通道在代码里长得一样，差别只在「那个数有没有出现在屏幕上」）。
// 我原来这一份只在红的时候说话 —— 所以「它通过了」和「它没跑」在屏幕上一模一样。
let total = 0
for (const name of files) {
  const part = JSON.parse(fs.readFileSync(new URL('../content/parts/' + name + '.json', import.meta.url), 'utf8'))
  for (const row of [...(part.rules ?? []), ...(part.events ?? [])]) {
    for (const t of row.then ?? []) if (typeof t.say === 'string' && t.say.trim().startsWith('{')) total++
  }
}
if (bad) { console.error(bad + ' 处台词解析失败（载入期会崩，任何一局第 1 步都断）'); process.exitCode = 1 }
else console.log('✓ 我的五个分件：rules/events 里 ' + total + ' 句 say 都能解析（含 $ 变量）—— 绿的时候也报这个数，否则「它通过了」和「它没跑」在屏幕上一样')
