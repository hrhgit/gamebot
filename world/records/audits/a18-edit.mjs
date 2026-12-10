// 逐处核的编辑工具（a18，2026-12-03）
//
// 起因：一次编辑里两处 replace，而 `if (t === before)` 只证明「至少一处改了」——
// 第一处因缩进不匹配没命中，第二处命中了，于是检查通过，而我以为两处都加了。
//
// 用法：node records/audits/a18-edit.mjs <文件> <旧串文件1> <新串文件1> [<旧串文件2> <新串文件2> …]
// 它对每一处单独核：① 旧串出现次数（必须恰好 1）② 替换后新串真的在 ③ 读回核对
import fs from 'node:fs'
import path from 'node:path'

const [file, ...pairs] = process.argv.slice(2)
if (!file || pairs.length < 2 || pairs.length % 2 !== 0) {
  console.error('用法: <文件> <旧串1> <新串1> [<旧串2> <新串2> …]')
  process.exit(2)
}
const before = fs.readFileSync(file, 'utf8')
let t = before
let applied = 0
for (let i = 0; i < pairs.length; i += 2) {
  const oldBit = fs.readFileSync(pairs[i], 'utf8')
  const newBit = fs.readFileSync(pairs[i + 1], 'utf8')
  const n = t.split(oldBit).length - 1
  // ① 逐处核：旧串必须恰好 1 次
  if (n !== 1) { console.error('✗ 第 ' + (i / 2 + 1) + ' 处：旧串在文件里出现 ' + n + ' 次（必须恰好 1）——这一处没改'); process.exit(1) }
  t = t.replace(oldBit, newBit)
  // ② 逐处核：新串真的在
  if (!t.includes(newBit)) { console.error('✗ 第 ' + (i / 2 + 1) + ' 处：替换后新串不在——这一处没改'); process.exit(1) }
  applied++
  console.log('✓ 第 ' + (i / 2 + 1) + ' 处生效')
}
// ③ 全都没改 vs 至少一处：这时才用整体比较（它只能兜底）
if (t === before) { console.error('✗ 整体没变'); process.exit(1) }
if (applied !== pairs.length / 2) { console.error('✗ 只生效 ' + applied + ' / ' + (pairs.length / 2) + ' 处'); process.exit(1) }
fs.writeFileSync(file, t)
const back = fs.readFileSync(file, 'utf8')
if (back !== t) { console.error('✗ 读回不一致'); process.exit(1) }
console.log('已写入并读回核对：' + path.basename(file) + '（' + (pairs.length / 2) + ' 处全生效）')