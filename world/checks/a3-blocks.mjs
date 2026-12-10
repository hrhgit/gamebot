/*
 * a8 第 42 条：凡是写 closures 事实的选项/规则，按继承链算出的有效 block
 * 必须等于那个事实所属的支线块（option.block ?? menu.block ?? file.block；规则用 rule.block）。
 *
 * 为什么要有：一个事实有多个写入者时，落错块的那一条**不报错**——
 * 它只是那条路不算数（a8 的 menu:relay_boy/tell_boy_where 就是这样被掩盖了一整天）。
 *
 * 扫描方式：**递归整棵分件对象**找 { now } 与 { set }，不枚举字段——
 *   枚举字段的扫法每加一栏就漏一次（今晚四个人各踩了一次：changes 漏 then、
 *   then[].changes 漏直接写在 then 项上的 now、reason 完全扫不到）。
 * 怎么找到的：只认「写的那个事实在全库某个 blocks[].closures 里登记过」的写入；
 *   分母 = 这类写入的条数（不是选项数，也不是事实数）。
 * 仍然看不见的：写在 reason / said / text 等**字符串里**的收场名（那是自然语言，本检查不解析）。
 */
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { writeSync } from 'node:fs'

// a9 ①：失败时也要有一句总结——否则读者看到的是「这一行没出现」，而不是「他失败了」。
// 用 exit 事件保证任何退出路径（含 assert 抛出的未捕获异常）都打这一句。
process.on('exit', code => { if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / AssertionError 是真的，别把这一屏读成通过') })
// 兜底之外的兜底：exit 事件在未捕获异常时会跑（实测三条路都跑），但如果哪天默认行为变了，uncaughtException 是更早的一站。
// 接管了默认行为就必须自己把默认行为做完：打栈 + 置失败 + 退出。否则崩溃会变成 exit 0。
// 接管了默认行为就必须自己把默认行为做完：打栈 + 退出。
// 而栈要用 fs.writeSync 同步写——console.error 后紧跟 process.exit 会把缓冲丢掉（实测）。
process.on('uncaughtException', error => {
  // a9 ⑦：两句话合成一次写入——stderr 和 stdout 是两条流，各自的顺序有保证、它们之间的顺序没有。
  // 一次 writeSync 内部不会被打断，所以读者看到的顺序就是这里写的顺序。
  try {
    const stack = error && error.stack ? String(error.stack) : String(error)
    // a21 ③：栈是线索，位置是现状——把第一处 at …:行:列 单独拎出来放在最前。
    const where = (stack.match(/\(?([^()\s]+:\d+:\d+)\)?/) ?? [])[1]
    writeSync(2, '✗ 抛错位置：' + (where ?? '（栈里取不到行号）') + '\n'
      + stack + '\n'
      + '✗ 上面这一处抛错之后的节全部没有执行——不是它们通过了，是这一支在抛错处就结束了。\n')
  } catch {}
  process.exitCode = 1  // 让进程自然退出：没有「早退」这个状态
})


// 自锚：写在开头（截断砍的是尾部）。它自己盯着自己——余量涨到最小节那么大时报出建议值，不用人调。
// 【职责只有一条】护「本检查文件自己」的行数形状：低于下限 = 被截断；余量 >= 最小节 = 阈值过期。
// 【它不护内容文件】分件被截断的闸是引擎载入那一刻的 JSON.parse。2026-12-02 抽验：把 a3-bank.json
// 截掉 30% -> 先响的是「公开接口拒绝 new · 不是合法 JSON」，我这 15 支自锚一支都没响。
{
  const source = readFileSync(new URL(import.meta.url), 'utf8')
  const rows = source.split('\n')
  const own = rows.length
  const floor = 121
  // 最小的一节有多少行（按 // 一、二、三… 分节标题的间距自己算）
  const marks = []
  rows.forEach((row, i) => { if (/^\/\/ [一二三四五六七八九十]/.test(row.trim())) marks.push(i) })
  const gaps = marks.slice(1).map((row, i) => row - marks[i])
  // a11：标题紧挨标题的是排版，不是节——只算「真的有正文」的那一段（间隙 ≥ 3 行）
  const real = gaps.filter(n => n >= 3)
  // 没有分节标题的检查：退化成「最小的一段」（连续 ≥3 行的非空行），同样留一格；不可砍的碎行不计
  const runs = []
  let run = 0
  for (const row of rows) { if (row.trim() === '') { if (run) runs.push(run); run = 0 } else run++ }
  if (run) runs.push(run)
  const usable = runs.filter(n => n >= 3)
  const unit = real.length ? Math.min(...real) : (usable.length ? Math.min(...usable) : 0)
  const minGap = unit
  // a18：行数 < 下限有两种真因（真截断 / 下限被调高），按差得多少分开说。
  if (own < floor) {
    const shortfall = floor - own
    const why = (minGap > 0 && shortfall <= minGap)
      ? '更可能是下限过期（差得比最小的一节还少）——把下限调到 ' + own + ' 附近'
      : '文件可能被截断（差得超过最小的一节）——先恢复内容，再谈下限'
    throw new Error('自锚：本文件只剩 ' + own + ' 行（下限 ' + floor + '）——' + why)
  }
  const margin = own - floor
  if (minGap && margin >= minGap) {
    console.error('✗ 锚已失效：余量 ' + margin + ' ≥ 最小的一节 ' + minGap + '。说明文件比阈值长了 ' + margin + ' 行以上，而判据要求余量小于 ' + minGap + '。')
    console.error('  解一（默认）：把下限提到 ' + (own - minGap + 1) + ' 行；')
    console.error('  解二：若刚删过一节、或本次就是要缩短文件，那下限保持不动，但必须写明「为什么余量可以 ≥ 最小节」。')
    throw new Error('自锚失效')  // 抛而不早退：stdout 不会丢，且这一支真的停住
  }
}


const owners = new Map()
for (const name of readdirSync('content/parts')) {
  const part = JSON.parse(readFileSync('content/parts/' + name, 'utf8'))
  for (const block of part.blocks ?? []) {
    for (const closure of block.closures ?? []) if (closure.fact && !owners.has(closure.fact)) owners.set(closure.fact, block.id)
  }
}

const problems = []
let writes = 0
let leaves = 0
// 递归整棵对象，收集它自己写的收场事实（{now} 或 {set:"x=…"}），
// 并记住每一处写入「从哪一层继承 block」——继承链是 option.block ?? menu.block ?? part.block。
const collect = (node, inherited, where) => {
  if (Array.isArray(node)) return node.forEach(row => collect(row, inherited, where))
  if (!node || typeof node !== 'object') return
  // 继承链：这一层自己声明了 block 就用它（选项、菜单、规则各自可覆盖），否则沿用上层
  const effective = node.block ?? inherited
  const fact = typeof node.now === 'string' ? node.now
    : typeof node.set === 'string' ? node.set.split('=')[0].trim() : null
  if (fact && owners.has(fact)) {
    writes++
    if (effective !== owners.get(fact))
      problems.push(`${where} 写 ${fact}，有效块 ${effective ?? '(无)'} ≠ 归属 ${owners.get(fact)}`)
  }
  for (const [key, value] of Object.entries(node)) {
    if (!value || typeof value !== 'object') continue
    collect(value, effective, where + '.' + key)
  }
}
for (const name of readdirSync('content/parts').filter(file => file.startsWith('a3-'))) {
  const part = JSON.parse(readFileSync('content/parts/' + name, 'utf8'))
  for (const menu of part.menus ?? []) {
    leaves += (menu.options ?? []).length
    collect(menu.options ?? [], menu.block ?? part.block, name + ' · ' + menu.id)
  }
  for (const rule of part.rules ?? []) collect(rule.then ?? [], rule.block ?? part.block, name + ' · 规则 ' + rule.id)
}

assert.ok(writes > 0, '未跑：一个写 closures 事实的地方都没扫到')
assert.deepEqual(problems, [], '这些写入落错了块（不报错，但那条路不算数）：\n' + problems.join('\n'))
console.log(`有效 block：全库 ${owners.size} 个收场事实；递归扫了我 ${leaves} 个一级选项，其中写已登记收场的 ${writes} 条，全部落在归属块上。`)
console.log('扫描方式：递归整棵对象找 {now}/{set}（含 then、outcomes、嵌套 options）；不解析 reason/said/正文里的自然语言。')