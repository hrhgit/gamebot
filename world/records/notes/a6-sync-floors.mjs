// 同步两份检查里所有「第③类」下限（a17：「手算那一步正是我这一夜错了四次的地方」）。
//   node records/notes/a6-sync-floors.mjs                # 同步两份正式文件
//   node records/notes/a6-sync-floors.mjs a.mjs b.mjs    # 只同步指定的（用来对副本做红测）
//
// 四段各管一件事（a17 的工具链）：① 算 ② 写回 ③ 读回核对 ④ 幂等（已在本值就不动文件）。
// a18：闸的红测看「红不红」，工具的红测看「改不改回去 + 幂等」。
import { readFileSync, writeFileSync } from 'node:fs'

const FILES = process.argv.length > 2 ? process.argv.slice(2) : ['checks/a6-watch.mjs', 'checks/a6-field.mjs']
const NL = String.fromCharCode(10)

// a18 的分层：**「两处写法恰好一样」不是判据，是巧合。**
//
// **而「两处各算一遍再对账」是这个工具【做不到】的那一半** —— 它算了一遍并写回，
// 而「检查内部算的那一遍对不对」由检查自己那条判据看着：
//     if (SELF_LINES - FLOOR_LINES >= minGap) fail(...)
// 那是【检查自己算的余量 vs 检查自己算的最小节】—— 与工具那次计算是不同的两次。
// 所以这两处的对账是成立的：工具写值，检查用自己算的数去判它。
//（而彻底的办法是共享函数——那是两个文件之间的重构，今晚不做，记在这里。）
//
// 这个工具能保证的：① 它自己前后一致（写回后行数不变）② 幂等（已在本值就不动文件）。
// 它保证不了的：它算的 `行数 − 最小节 + 1` 和检查内部的算法【是不是同一个】——那只能靠检查那条判据。
// 这里把它做成【一处】——算行数只在这一行出现，检查里那行是【同一件事的第二处写法】。
// 彻底的办法是共享函数（两个文件之间的重构），今晚不做，记在这里。
const countLines = s => s.split(NL).length

for (const p of FILES) {
  const src = readFileSync(p, 'utf8')
  const lines = src.split(NL)
  const total = lines.length
  const heads = []
  lines.forEach((l, i) => { if (/^\/\* /.test(l)) heads.push(i) })
  let minGap = Infinity
  for (let k = 1; k < heads.length; k++) { const g = heads[k] - heads[k - 1]; if (g >= 3) minGap = Math.min(minGap, g) }
  if (!Number.isFinite(minGap)) { console.error('✗ ' + p + '：没有节头，没法算最小节——停下'); process.exitCode = 1; continue }
  const floor = total - minGap + 1
  const bytes = Buffer.byteLength(src, 'utf8')
  const i = lines.findIndex(l => l.includes('const FLOOR_LINES ='))
  const j = lines.findIndex(l => l.includes('const FLOOR_BYTES ='))
  const sec = lines.findIndex(l => l.includes('const SECTION_FLOOR ='))
  if (i < 0 || j < 0) { console.error('✗ ' + p + '：找不到 FLOOR_LINES / FLOOR_BYTES——停下'); process.exitCode = 1; continue }
  const oldFloor = Number(lines[i].match(/\d+/)[0])
  const oldBytes = Number(lines[j].match(/\d+/)[0])
  const oldSec = sec >= 0 ? Number(lines[sec].match(/\d+/)[0]) : null
  // ④ 幂等：已经在本值就不写文件
  if (oldFloor === floor && oldBytes === bytes - 600 && (sec < 0 || oldSec === heads.length)) {
    console.log(p + '：✓ 已在本值（' + floor + '）——没动文件（幂等）')
    continue
  }
  lines[i] = lines[i].replace(/FLOOR_LINES = \d+/, 'FLOOR_LINES = ' + floor)
  lines[j] = lines[j].replace(/FLOOR_BYTES = \d+/, 'FLOOR_BYTES = ' + (bytes - 600))
  if (sec >= 0) lines[sec] = lines[sec].replace(/SECTION_FLOOR = \d+/, 'SECTION_FLOOR = ' + heads.length)
  const out = lines.join(NL)
  writeFileSync(p, out)
  // ③ 读回核对（a1 那条）：**不只看行数，还要【用同样的公式重算一遍】，两次算出同一个值才算成功。**
  // 这是「口径分开之后会红」的那条——口径一旦分开，重算的结果就会和写回的不一致。
  const back = readFileSync(p, 'utf8')
  const backLines = back.split(NL)
  const backTotal = countLines(back)
  if (backTotal !== total) { console.error('✗ ' + p + '：写回后行数变成 ' + backTotal + '（写之前是 ' + total + '）——停下'); process.exitCode = 1; continue }
  const backHeads = []
  backLines.forEach((l, k) => { if (/^\/\* /.test(l)) backHeads.push(k) })
  let backGap = Infinity
  for (let k = 1; k < backHeads.length; k++) { const g = backHeads[k] - backHeads[k - 1]; if (g >= 3) backGap = Math.min(backGap, g) }
  const backFloor = backTotal - backGap + 1
  if (backFloor !== floor) { console.error('✗ ' + p + '：回读重算得 ' + backFloor + '，而写回的是 ' + floor + '——两处口径分开了'); process.exitCode = 1; continue }
  if (!new RegExp('FLOOR_LINES = ' + floor + '\\b').test(back)) { console.error('✗ ' + p + '：写回后找不到 FLOOR_LINES = ' + floor + '——停下'); process.exitCode = 1; continue }
  console.log(p + '：总行 ' + total + ' · 最小节 ' + minGap + ' · 下限 ' + oldFloor + ' → ' + floor + (sec >= 0 ? ' · 节数下限 ' + heads.length : '') + ' · ✓ 读回核对过（行数不变）')
}