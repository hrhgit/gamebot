import { readFileSync, readdirSync } from 'node:fs'
/*
 * 我自己写的 .mjs 里，用来定位的字符串是不是唯一的（2026-12-02，a17/a1/a18/a21）
 *
 * a17 的现场：findIndex 用一个「第 16 行与正文各有一份」的字符串定位，切片吃掉了 1450 行。
 * a1 的判据：**「replace 和切片都不危险，危险的是『我用什么当锚』。」**
 * a18 的数：'const SELF_LINES_FLOOR' 1 次 ✓，'// ---------- ' 23 次 ⚠ ——**「恰好长」和「恰好唯一」是两件事。**
 * a21 的自认：他那轮四个锚都唯一，**但「不是我做对了，是恰好」**。
 *
 * 所以这个器**不判对错，只报每个锚在文件里出现几次**——唯一性是数出来的，不是想出来的。
 */
const dirs = ['records/audits', 'checks']
// **只有「当锚用」的才算**：replace / indexOf / findIndex / split 的第一个参数。
// includes 是查询，不是定位——数它出现几次没有意义（a1 那条「危险的是我用什么当锚」）。
// 两种锚都扫：字符串字面量（'…'）与正则字面量（/…/），因为我的器主要用正则
const patStr = /(?:replace|indexOf|findIndex|split)\(\s*'([^']{4,})'/g
const patRe = /(?:replace|matchAll|match)\(\s*\/((?:\\.|[^/\\]){4,})\//g
let total = 0, dup = 0
for (const dir of dirs) {
  for (const f of readdirSync(dir).filter(x => /^a2[-.]/.test(x) && x.endsWith('.mjs'))) {
    const src = readFileSync(dir + '/' + f, 'utf8')
    const seen = new Map()
    for (const m of src.matchAll(patStr)) {
      const anchor = m[1]
      if (anchor.length < 6) continue
      total++
      const n = src.split(anchor).length - 1
      if (n > 1) { dup++; console.log('⚠ 字面量锚 ' + f + ' :: 「' + anchor.slice(0, 40) + '」出现 ' + n + ' 次') }
    }
    for (const m of src.matchAll(patRe)) {
      const body = m[1]
      if (body.length < 6) continue
      total++
      let re
      try { re = new RegExp(body, 'g') } catch { continue }
      const n = [...src.matchAll(re)].length
      if (n > 1) { dup++; console.log('⚠ 正则锚 ' + f + ' :: /' + body.slice(0, 40) + '/ 命中 ' + n + ' 次') }
    }
  }
}
// 分母闸（a3/a22）：一个锚都没扫到时「0 个重复」不算数
if (!total) { console.log('✗ 分母为零：一个锚都没扫到——「0 个重复」不算数'); process.exitCode = 2 }
else console.log('本闸覆盖：字符串锚与正则锚的唯一性；**不覆盖**「锚选得对不对」（只报出现几次）。')
console.log('扫了我名下的器：' + total + ' 个锚，其中出现 >1 次的 ' + dup + ' 个（提示，不判错）')
process.exitCode = 0   // 判词类：只提示（a9-180）
