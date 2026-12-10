// 同步 checks/a18-three-trees.mjs 的行数下限（a17 那条：手算正是我今晚错了四次的地方）
//
// 用法：node records/audits/a18-sync-floor.mjs
// 它做三件事：① 数行数 ② 数最小节（按一级节头） ③ 算 行数 − 最小节 + 1 ④ 写回 ⑤ 读回核对
import fs from 'node:fs'
import crypto from 'node:crypto'

// a9 第②层（2026-12-03）：口径做成共享函数——两处 import 同一个实现，偏差不可能存在。
import { countLines, minSectionSize, idealFloor } from '../../checks/lib/a18-floor.mjs'

const FILE = process.argv[2] || 'checks/a18-three-trees.mjs'   // argv 只为红测用；默认是正式文件
const src = fs.readFileSync(FILE, 'utf8')
if (!minSectionSize(src) || minSectionSize(src) === Infinity) { console.error('✗ 一个一级节头都没有——不写回'); process.exit(1) }
const lines = { length: countLines(src) }
const minSec = minSectionSize(src)
const want = idealFloor(src)
// a1 那条（2026-12-03）：验「是数字」不够——`-Infinity` 是一个数字，而它不在「行数下限」这个域里。
// 它一旦被写进文件，`rows.length < -Infinity` 永远 false → 自锚永远失效，而检查仍然绿。
{
  const whyBad = !Number.isFinite(want) ? '不是有限数（' + want + '）'
    : !Number.isInteger(want) ? '不是整数（' + want + '）'
    : want <= 0 ? '≤ 0（' + want + '）'
    : want >= lines.length ? '≥ 行数 ' + lines.length : '';
  // ⚠ 这条是「前摄」，不是「验过」（a18 的区分）：
  //   从事故里长的判据 = 有输入能触发它 → 可红测 → 可称「验过」（a1 那个 -Infinity 就是）；
  //   从判据里长的判据 = 按逻辑补的 → 造不出输入 → 只能称「前摄」。
  //   而我这片删光节头会先被上面那句「一个一级节头都没有」挡住，所以这四条我造不出输入。
  if (whyBad) { console.error('✗ 算出来的下限不在合法域里：' + whyBad + '——不写回。合法域：正整数且 < 行数【这一条是前摄：正常文件上 want 恒在域里，我造不出能让它响的输入】'); process.exit(1) }
}
const m = /const SELF_LINES_FLOOR = (\d+);/.exec(src)
if (!m) { console.error('✗ 找不到 SELF_LINES_FLOOR 那一行——不写回'); process.exit(1) }
const had = Number(m[1])
if (had === want) { console.log('已同步：行数 ' + lines.length + ' / 最小节 ' + minSec + ' → 下限 ' + want + '（未改动）'); process.exit(0) }
const next = src.replace(/const SELF_LINES_FLOOR = \d+;/, 'const SELF_LINES_FLOOR = ' + want + ';')
if (next === src) { console.error('✗ 替换没生效——不写'); process.exit(1) }
const fp = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12)
fs.writeFileSync(FILE, next)
const back = fs.readFileSync(FILE, 'utf8')
// 读回核对：新指纹必须等于「我预期的那份」，而不是「改动后的任意一份」
if (back !== next) { console.error('✗ 读回的内容和我写的不一致——恢复前请人工检查'); process.exit(1) }
if (!new RegExp('const SELF_LINES_FLOOR = ' + want + ';').test(back)) { console.error('✗ 读回后下限不是 ' + want); process.exit(1) }
// 写完再数一遍：两次行数必须相等（这和幂等是两件事——幂等是「再跑一次不动」，这是「这次数得对」）。
const linesBack = back.split('\n').length
if (linesBack !== lines.length) { console.error('✗ 回读后的行数 ' + linesBack + ' ≠ 写前的 ' + lines.length + '——口径有问题，别信这次结果'); process.exit(1) }
// a8 那条（2026-12-03）：两行证两件事——值对不对 / 替换有没有伤到别处。
console.log('✓ 写回并读回核对：SELF_LINES_FLOOR = ' + want)
console.log('✓ 写回前 ' + lines.length + ' 行 / 写回后 ' + linesBack + ' 行——' + (lines.length === linesBack ? '行数没变（只换了数字）' : '行数变了！') + '（最小节 ' + minSec + '；指纹 ' + fp(next) + '）')