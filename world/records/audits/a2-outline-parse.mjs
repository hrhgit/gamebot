import { readOutlines, outlineGraph } from '../../checks/lib/outlines.mjs'
import { readFileSync, readdirSync } from 'node:fs'
/*
 * 用真正的 parser 验我的大纲（不是我自己写的替代判据）
 *
 * 触发：team_check 报「a2.json 的块 loc:east_landing 格式有误」，而我不该靠读报错猜缺哪个字段——
 * 直接调 readOutlines / outlineGraph，让检查自己告诉我。
 *
 * 两条判据原文（checks/lib/outlines.mjs）：
 *   第 9 行  kinds = ['place','character','branch','ending']   块的 kind 可以是四种
 *   第 65 行 if (['character','branch'].includes(kind) && !known.has(id))   但「必须登记」只要求两类
 *   第 28 行 块的必需字段：id / kind / owner / title / bones{start,turn,ends[]} / progress / missing / links[]
 *   第 10 行 links 的 type 只能是：属于 / 引出 / 需要 / 相撞 / 取代
 */
const world = process.cwd()
const problems = []
const read = readOutlines(world)
for (const p of read.problems) problems.push(p)
const declarations = []
for (const f of readdirSync('content/parts')) {
  const p = JSON.parse(readFileSync('content/parts/' + f, 'utf8'))
  for (const b of p.blocks ?? []) declarations.push(b)
}
outlineGraph(world, declarations, new Map(), new Map(), (where, msg) => problems.push(where + ': ' + msg))
const mine = problems.filter(p => /a2/.test(p))
const others = problems.filter(p => !/a2/.test(p))
for (const p of mine) console.log('✗ ' + p)
for (const p of others) console.log('（别人的）' + p)
// 项数核对（a18）：大纲里写「menu:X 共 N 条」的，逐个和内容现数对。
// 写成「可用 menu:X 现数核对」而不是死数——但死数还是可能在别处出现，所以这里也验。
{
  const menus = new Map()
  for (const f of readdirSync('content/parts').filter(x => /^a2(-|\.)/.test(x))) {
    const p = JSON.parse(readFileSync('content/parts/' + f, 'utf8'))
    for (const m of p.menus ?? []) menus.set(m.id, (m.options ?? []).length)
  }
  let stale = 0
  for (const b of read.blocks.filter(x => x.owner === 'a2')) {
    for (const m of String(b.progress ?? '').matchAll(/menu:([a-z_]+) 共 (\d+) 条/g)) {
      const real = menus.get('menu:' + m[1])
      if (real !== undefined && Number(m[2]) !== real) { console.log('✗ 项数过期：' + b.id + ' 说 menu:' + m[1] + ' 共 ' + m[2] + ' 条，实际 ' + real); stale++ }
    }
  }
  console.log('项数核对：过期 ' + stale + ' 处')
  if (stale) mine.push('项数过期 ' + stale + ' 处')
}
console.log('我的大纲块 ' + read.blocks.filter(b => b.owner === 'a2').length + ' 个；与我相关问题 ' + mine.length + ' 条；别人 ' + others.length + ' 条')
if (!read.blocks.filter(b => b.owner === 'a2').length) { console.log('✗ 分母为零：一个我的块都没读到'); process.exitCode = 2 }
else process.exitCode = mine.length ? 1 : 0
