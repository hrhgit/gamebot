/*
 * a8 只读：往分件里写正文之后的自查（a4 那次事故的三条落地）
 *
 * a4 的真因：他手拼 "text": "…\n…"，**转义在这一层被吃掉**，落进 JSON 的是真换行。
 *   · node --check 抓不到（那是 JS 检查，不是 JSON）
 *   · 只有 JSON.parse 抓得到——**真换行出现在字符串里，JSON.parse 必失败**
 *
 * ⚠ 我第一版搞错了一件事（自查发现）：**解析之后字符串里出现 U+000A 是正常的**——
 *   那正是合法转义 \n 的结果。拿「解析后的值」扫控制字符，会把所有多行正文都报成错。
 *   正确的判据只有一个：**JSON.parse 能不能过**。所以这里不再扫解析后的值。
 *
 * 用法：
 *   node records/audits/a8-partcheck.mjs <分件路径>
 * 只读；有问题 exit 1。
 */
import { readFileSync } from 'node:fs'

const [, , target] = process.argv
if (!target) { console.log('用法：node records/audits/a8-partcheck.mjs <分件路径>'); process.exit() }

let text
try { text = readFileSync(target, 'utf8') } catch (e) { console.log('✗ 读不到文件：' + e.message); process.exit(1) }

let data
try { data = JSON.parse(text) } catch (e) {
  console.log('✗ JSON.parse 失败——很可能是有真换行／未转义引号被写进了字符串：' + e.message)
  console.log('  （node --check 抓不到这个；用 JSON.stringify 生成字符串就不会有这问题）')
  process.exit(1)
}

const count = list => (list ?? []).length
// 「项」有歧义（a1/a8 对过一次账）：**叶子**（点了就出正文的）与**组**（点了展开下一层的）分开数。
// 分开记的用处：截断时「叶子没变、组少了 1」是结构被改；「两个一起少」才是整段被砍。
let leaves = 0, groups = 0
const countOpts = list => { for (const o of list ?? []) { if (o.options && o.options.length) { groups++; countOpts(o.options) } else leaves++ } }
for (const m of data.menus ?? []) countOpts(m.options)

// 信息项：有多少段正文是多行的（合法，只是报个数，不当错）
let multiline = 0
const walk = node => {
  if (typeof node === 'string') { if (node.includes('\n')) multiline++; return }
  if (Array.isArray(node)) return node.forEach(walk)
  if (node && typeof node === 'object') for (const k of Object.keys(node)) walk(node[k])
}
walk(data)

// 长行闸（a9/a16 那条）：**单行约 2034 字符也会被 read 工具截，而 totalLines 照报全量**——
// 所以「最长行超过 2000」比「文件超过 50KB」更该防：50KB 只在整份读整份写时出事，
// 单行超长在任何一次 read 里都会出事，哪怕只想看一眼那一行。
const rawLines = text.split('\n')
const longLines = rawLines.map((l, i) => [i + 1, l.length]).filter(([, n]) => n > 2000)
if (longLines.length) {
  console.log('✗ 有 ' + longLines.length + ' 行超过 2000 字符（read 工具读到这里会被切断）：')
  for (const [n, len] of longLines.slice(0, 5)) console.log('   第 ' + n + ' 行 ' + len + ' 字符')
  console.log('  （改法：长正文主动断行，或把历史挪进 notes，字段只留当前状态）')
  process.exitCode = 1
} else {
  const maxLine = Math.max(...rawLines.map(l => l.length))
  console.log('✓ ' + target + '：JSON.parse 通过（真换行／未转义引号这类一定在这一步被挡住）｜最长行 ' + maxLine + ' 字符（上限 2000）')
}
console.log('  结构：菜单 ' + count(data.menus) + ' / 叶子 ' + leaves + ' / 组 ' + groups + ' / 规则 ' + count(data.rules) +
  ' / 事件 ' + count(data.events) + ' / 块 ' + count(data.blocks) + ' / 地点 ' + count(data.places) + ' / 对象 ' + count(data.entities))
console.log('  （「叶子」是点了就出正文的，「组」是点了展开下一层的——两个数分开记，才看得出少的是哪一种）')
  console.log('  多行正文 ' + multiline + ' 段（合法转义的结果，不是错）')
console.log('  （把结构数记下来，下次改完再对一遍——截断不会报错，只少东西）')
