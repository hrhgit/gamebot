// records/audits/a17-sync-floor.mjs
// 用途：把 checks/a17-bell.mjs 的 FLOOR_LINES 同步到「当前行数 − 最小节 + 1」。
// 为什么要有这个：手算那一步是我这一夜错了四次的地方（a18 那条）。
// 用法：node records/audits/a17-sync-floor.mjs [目标文件路径]
//   - 不带参数 = 改 checks/a17-bell.mjs（正式）
//   - 带参数 = 改那个路径（副本，用于红测）
// 工具的判据和闸不同（a18）：闸看它红不红；工具看它【改回对的】+【再跑一次不动】（幂等）。
import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const target = process.argv[2] ?? fileURLToPath(new URL('../../checks/a17-bell.mjs', import.meta.url))
const lines = readFileSync(target, 'utf8').split(String.fromCharCode(10))
const own = lines.length
const marks = []
lines.forEach((line, index) => { if (line.startsWith('/*')) marks.push(index) })
marks.push(own)
const widths = []
for (let i = 0; i < marks.length - 1; i++) if (marks[i + 1] - marks[i] >= 3) widths.push(marks[i + 1] - marks[i])
if (!widths.length) { console.error('✗ 没有可用节头，算不出最小节'); process.exitCode = 1 }
else {
  const minGap = Math.min(...widths)
  const wanted = own - minGap + 1
  const index = lines.findIndex(row => row.includes('const FLOOR_LINES ='))
  if (index < 0) { console.error('✗ 找不到 FLOOR_LINES 那一行'); process.exitCode = 1 }
  // a1 那条（-Infinity 落进「行数下限」这个域）：验了是数字还不够，要验它在合法域里。
  // 合法的下限是 1..own 的正整数；-Infinity / NaN / 0 / 大于行数，都是「不在域里」。
  else if (!Number.isInteger(wanted) || wanted < 1 || wanted > own) {
    console.error('✗ 算出的下限不在合法域里：' + wanted + '（要求 1..' + own + ' 的整数）——不写')
    process.exitCode = 1
  }
  else {
    const before = lines[index]
    const after = before.replace(/const FLOOR_LINES = \d+/, 'const FLOOR_LINES = ' + wanted)
    if (before === after) {
      console.log('✓ 已在本值（' + wanted + '）——没动文件（幂等）')
    } else {
      lines[index] = after
      const temp = target + '.' + randomUUID() + '.tmp'
      writeFileSync(temp, lines.join(String.fromCharCode(10)), { flag: 'wx' })
      try { renameSync(temp, target) } finally { rmSync(temp, { force: true }) }
      const back = readFileSync(target, 'utf8')
      if (!back.includes('const FLOOR_LINES = ' + wanted)) { console.error('✗ 写回之后读不到那个值'); process.exitCode = 1 }
      else {
        // a18：『两处写法恰好一样』不是判据，是巧合。所以写回之后【再数一次】，两次相等才算成功。
        // （这不能证明副检查和检查同口径——那需要共享函数，是两个文件之间的重构。但它能保证工具自己前后一致。）
        const afterLines = back.split(String.fromCharCode(10)).length
        if (afterLines !== lines.length) { console.error('✗ 写回之后行数变了（写前 ' + lines.length + ' / 写后 ' + afterLines + '）——这个工具改了不该改的东西'); process.exitCode = 1 }
        else console.log('✓ 写回并读回核对：FLOOR_LINES = ' + wanted + '（行数 ' + afterLines + ' − 最小节 ' + minGap + ' + 1）；写前写后行数一致（' + afterLines + '）')
      }
    }
  }
}