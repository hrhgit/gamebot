// 通用补丁工具（第三代）：默认 dry-run，空字符串拒绝，写前先读，写后回验
//   用法：node records/notes/a6-patch.mjs <file> <json-edits> [--write]
//   **2026-12-05 的事故：我用 {"from":"","to":"x"} 自测它，而 split('') 把整份文件
//   切成了 x 流。工具报了成功，因为空字符串【永远找得到】。它是我的错，而工具该拦。**
import { readFileSync, writeFileSync } from 'node:fs'
const ARGS = process.argv.slice(2)
const WRITE = ARGS.includes('--write')
const [FILE, EDITS] = ARGS.filter(a => !a.startsWith('--'))
if (!FILE || !EDITS) { console.error('用法: node a6-patch.mjs <file> <json-edits> [--write]'); process.exit(2) }
let edits
try { edits = JSON.parse(EDITS) } catch (e) { console.error('EDITS 不是合法 JSON: ' + e.message); process.exit(2) }
if (!Array.isArray(edits)) { console.error('edits 必须是数组'); process.exit(2) }
// ①② 的检查全在【改之前】
for (const e of edits) {
  for (const k of ['from', 'to', 'replace', 'with']) {
    if (e[k] !== undefined && (typeof e[k] !== 'string' || e[k].length === 0)) {
      console.error('✗ ' + k + ' 必须是【非空字符串】——空字符串会让 split() 把整份文件切开（今晚的事故）');
      process.exit(2)
    }
  }
}
const before = readFileSync(FILE, 'utf8')
let text = before
let n = 0
for (const e of edits) {
  if (e.from !== undefined && e.to !== undefined) {
    const cnt = text.split(e.from).length - 1
    if (cnt === 0) { console.error('✗ 找不到: ' + e.from.slice(0, 50)); process.exit(3) }
    text = text.split(e.from).join(e.to); n += cnt
  } else if (e.replace !== undefined && e.with !== undefined) {
    const cnt = text.split(e.replace).length - 1
    if (cnt === 0) { console.error('✗ 找不到(replace): ' + e.replace.slice(0, 50)); process.exit(3) }
    text = text.split(e.replace).join(e.with); n += cnt
  } else { console.error('✗ 未知的编辑形式: ' + JSON.stringify(e)); process.exit(2) }
}
// ③ 若目标是 .json，改完先验能不能 parse
if (FILE.endsWith('.json')) {
  try { JSON.parse(text) } catch (e) { console.error('✗ 改完不是合法 JSON，不写: ' + e.message); process.exit(4) }
}
if (!WRITE) {
  console.log('[dry-run] 将替换 ' + n + ' 处 → ' + FILE + '（加 --write 才真写）')
  process.exit(0)
}
writeFileSync(FILE, text)
// 写完读回验
const back = readFileSync(FILE, 'utf8')
if (back !== text) { console.error('✗ 写回后内容不一致'); process.exit(5) }
if (FILE.endsWith('.json')) {
  try { JSON.parse(back) } catch (e) { console.error('✗ 写回后不是合法 JSON（已写！！）: ' + e.message); process.exit(6) }
}
console.log('✓ ' + n + ' 处替换 → ' + FILE + '（已读回验）')