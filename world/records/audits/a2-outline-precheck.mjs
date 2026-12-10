import { readOutlines } from '../../checks/lib/outlines.mjs'
/*
 * 改共用文件之前的前置自查（2026-12-02，被自己坑出来的一次）
 *
 * 我今天往 records/outlines/a2.json 的 next 里加了第 4 条，而 outlines.mjs 第 26 行的判据是
 *   if (!Array.isArray(outline.blocks) || !strings(outline.next) || outline.next.length > 3) throw …
 * → 整份大纲作废 → 我的 36 个块「从世界里消失」→ 所有人 links 指向它们的都成了悬空（13 条假红）。
 *
 * 教训：**写共用文件的第一步是读它的判据，不是读它的内容。**
 * 上限/形状这类规则不在数据里，在 checks/lib/*.mjs 里。
 *
 * 用法：改 records/outlines/*.json 前后各跑一次；输出 [] 才算过。
 */
const problems = readOutlines(process.cwd()).problems
if (!problems.length) console.log('✓ readOutlines 返回 []（大纲可读、没有悬空 links）')
else {
  console.log('✗ readOutlines 报 ' + problems.length + ' 条：')
  for (const p of problems) console.log('   ' + p)
  const head = problems.filter(p => /需要 blocks 数组|格式有误|重复登记/.test(p))
  if (head.length) console.log('   ↑ 这些是「整份作废」类的，剩下的多半是它的连锁（a9 那条判据）')
}
process.exitCode = problems.length ? 1 : 0
