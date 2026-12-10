// 安全地按「节」删一段（a6-230 的教训：`splice` 的边界必须是【验过】的，不是猜的）。
//   node records/notes/a6-cut-section.mjs <文件> <节标题前缀> --dry
//   node records/notes/a6-cut-section.mjs <文件> <节标题前缀>
//
// 它做四件事，而每一件都是为了让「删错」变成「拒绝」而不是「跑飞」：
//   ① 找节头：`/* <前缀>`——找不到就拒绝，不继续
//   ② 找边界：从节头往后找第一个「行首是 } 且下一行是空行」——找不到就拒绝
//   ③ **验边界像不像**：这一节的行数必须落在 [3, 300] 之间——落在范围外就拒绝
//   ④ 打印要删的范围和首末行，让人看一眼；加 --dry 就只打印不删
//
// a17 那句：**「整段 replace 成空」没有循环所以不会跑飞，但它也没有边界——删多删少取决于我给的锚。**
// 所以这里的锚不是「字符串」，是「一个节头 + 一个验过的行数区间」。
import { readFileSync, writeFileSync } from 'node:fs'

const [, , file, prefix, ...flags] = process.argv
const dry = flags.includes('--dry')
if (!file || !prefix) { console.error('用法：node records/notes/a6-cut-section.mjs <文件> <节标题前缀> [--dry]'); process.exit(1) }

const lines = readFileSync(file, 'utf8').split(String.fromCharCode(10))
const s = lines.findIndex(l => l.startsWith('/* ' + prefix))
if (s < 0) { console.error('✗ 找不到节头 `/* ' + prefix + '` ——拒绝（不猜位置）'); process.exit(1) }

let e = -1
for (let k = s + 1; k < lines.length - 1; k++) {
  if (lines[k].trim() === '}' && lines[k + 1].trim() === '') { e = k; break }
}
if (e < 0) { console.error('✗ 从第 ' + (s + 1) + ' 行往后找不到「} + 空行」的边界——拒绝（不删到文件尾）'); process.exit(1) }

const len = e - s + 1
if (len < 3 || len > 120) { console.error('✗ 这一节长 ' + len + ' 行（应在 3~120 之间）——不像一个节，拒绝'); process.exit(1) }
if (e + 2 < lines.length && /^\/\* /.test(lines[e + 2])) { e = -1 }
if (e < 0) { console.error('✗ 找到的边界后面紧跟另一个节头——不像这一节的结束，拒绝'); process.exit(1) }
if (e >= lines.length - 1) { console.error('✗ 边界落在文件最后一行——拒绝（那可能是文件尾）'); process.exit(1) }

console.log('要删：第 ' + (s + 1) + ' 行 → 第 ' + (e + 1) + ' 行（' + len + ' 行）')
console.log('  首：' + lines[s].slice(0, 70))
console.log('  末：' + lines[e].slice(0, 70))
if (dry) { console.log('（--dry：没删）'); process.exit(0) }

const out = [...lines.slice(0, s), ...lines.slice(e + 1)]
writeFileSync(file, out.join(String.fromCharCode(10)))
console.log('✓ 已删；文件 ' + lines.length + ' → ' + out.length + ' 行')