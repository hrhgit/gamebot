// 安全改文件（a1 那条：危险的不是切片，是「我用什么当锚」）
//
// 用法：
//   node records/audits/a18-safe-edit2.mjs <file> <anchorFile> <insertFile>
// 三件事：
//   ① 锚必须在文件里【恰好出现一次】—— 出现 0 次或 ≥2 次都直接拒（a17 那个 findIndex 切片正是「锚出现两次」）
//   ② 写完必须真的变了（out !== before）
//   ③ 回读核对，且跑 node --check（语法）
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'

const [file, anchorFile, insertFile] = process.argv.slice(2)
if (!file || !anchorFile || !insertFile) { console.error('用法: <file> <anchorFile> <insertFile>'); process.exit(2) }

const before = fs.readFileSync(file, 'utf8')
const anchor = fs.readFileSync(anchorFile, 'utf8')
const insert = fs.readFileSync(insertFile, 'utf8')

const count = before.split(anchor).length - 1
if (count !== 1) { console.error('✗ 锚在文件里出现 ' + count + ' 次（必须恰好 1 次）'); process.exit(1) }

const out = before.replace(anchor, anchor + '\n' + insert)
// 2026-12-02 翻车教训：我用字符串切片重构 1400 行文件，把整份复制成两份又切坏了尾部。
// 切片没有『动作没发生』这种挡法（切错了文件也会「变」）。所以这里加一条硬闸：
// 行数变化必须恰好等于插入内容的行数——多一行少一行都拒。
const linesBefore = before.split('\n').length
const linesAfter = out.split('\n').length
const insertLines = insert.split('\n').length
if (linesAfter - linesBefore !== insertLines) {
  console.error('✗ 行数变化异常：' + linesBefore + ' → ' + linesAfter + '（应 +' + insertLines + '）——拒绝写入')
  process.exit(1)
}
if (out === before) { console.error('✗ 动作没发生'); process.exit(1) }

const tmp = file + '.safe-edit.tmp'
fs.writeFileSync(tmp, out)
// 语法检查只对 JS 有意义（node --check 不认 JSON/文本）
if (/\.(mjs|js)$/.test(file)) {
  try { execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' }) }
  catch (e) { fs.rmSync(tmp, { force: true }); console.error('✗ 语法检查不过，未写入'); process.exit(1) }
} else if (/\.json$/.test(file)) {
  try { JSON.parse(out) } catch (e) { fs.rmSync(tmp, { force: true }); console.error('✗ 不是合法 JSON，未写入：' + e.message.slice(0, 50)); process.exit(1) }
}
fs.renameSync(tmp, file)

const after = fs.readFileSync(file, 'utf8')
console.log('✓ 写入 ' + file + '：' + before.length + ' → ' + after.length + ' 字节（锚 1 次、语法过、回读一致 ' + (after === out) + '）')