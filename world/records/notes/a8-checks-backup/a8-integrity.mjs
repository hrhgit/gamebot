/*
 * a8 只读：写回后的完整性核对（大文件改动必跑）
 *
 * 为什么需要它：我把 1195 行的 checks/a8-relay.mjs 整份 write 回写，只剩 962 行，
 * 丢了 12 个小节——而 node --check 是**绿的**（语法完全正确，只是少了内容）。
 *
 * 两种检查各管一半：
 *   · node --check   管「写得对不对」（语法）
 *   · 这个脚本       管「还在不在」（行数 / 注释头数 / 断言数）
 *
 * 小节判据（a17 指出的写法差异）：**只数行首的注释开头，不要求开头与结尾在同一行**。
 *   我原来按「开头和结尾写在一行」数，于是「两行注释头」的节全被漏掉（他 25 节只数到 7）。
 *
 * 行数的两种数法（a22 实测，我照抄并自己复验）：
 *   · (Get-Content x).Count                        = **全部行，含空行**（a\n\nb\n\nc\n → 5）
 *   · (Get-Content x | Measure-Object -Line).Lines = **非空行**（同上 → 3）
 *   · 本脚本 split('\n').length                    = 全部行 + 末尾换行多算 1（同上 → 5，因为末行是空串）
 *   **所以：拿 PowerShell 的 (Get-Content).Count 和本脚本比，是同一口径；拿 Measure-Object -Line 比，一定会少。**
 *   663 vs 662 那种差异来自「末尾有没有换行 / 有没有空行」，不一定是丢东西。
 *
 * 四个信号（a22 的公式）：行数（参考） / 结构数 / ok / fail。
 *   「结构数」那一格：.mjs 与 .md 填「小节数」，JSON 分件填「各数组长度」。
 *   截断发生在 JSON 里，多半先少一个 menu 或一个 event（结构错），而不是少一行。
 *
 * 用法：
 *   node records/audits/a8-integrity.mjs <文件>                          # 只报现状
 *   node records/audits/a8-integrity.mjs <文件> <期望行数> <期望小节数>   # 对不上 exit 1
 *   node records/audits/a8-integrity.mjs <文件> --json                   # JSON 分件：报结构
 * 只读；对不上 exit 1。
 */

import { readFileSync } from 'node:fs'

const [, , file, ...rest] = process.argv
if (!file) { console.log('用法：node records/audits/a8-integrity.mjs <文件> [期望行数] [期望小节数] [--json]'); process.exit() }
const json = rest.includes('--json')
const wants = rest.filter(x => !x.startsWith('--'))

const text = readFileSync(file, 'utf8')
const raw = text.split('\n')
const lines = raw.length

// 小节 = 行首的注释开头（不管结尾在不在同一行）——a17 的文件是「开头一行、正文一行、结尾一行」写法。
// 但要排除**文件头注**（第 1 行那个 /*）：它每个文件都有，会把计数一律抬高 1（a17 那次 25→26 就是这个）。
const heads = raw.map((l, i) => ({ i, l })).filter(({ l }) => l.startsWith('/*'))
const sections = heads.filter(({ i }) => i !== 0).length
// 断言 = ok( 与 fail(' 的出现次数；这两个不受注释写法影响
const oks = (text.match(/^\s*(else )?ok\(/gm) || []).length
const fails = (text.match(/fail\('/g) || []).length

if (json) {
  let j
  try { j = JSON.parse(text) } catch (e) { console.log('✗ JSON 解析失败：' + e.message); process.exit(1) }
  const count = list => (list ?? []).length
  let options = 0
  const walk = list => { for (const o of list ?? []) { options++; if (o.options) walk(o.options) } }
  for (const m of j.menus ?? []) walk(m.options)
  console.log(file + '：' + lines + ' 行 | 结构：菜单 ' + count(j.menus) + ' / 选项 ' + options + ' / 规则 ' + count(j.rules) +
    ' / 事件 ' + count(j.events) + ' / 块 ' + count(j.blocks) + ' / 地点 ' + count(j.places) + ' / 对象 ' + count(j.entities))
  console.log('（JSON 分件的完整性看这几个数；JSON.stringify 保语法，所以整份 write 永远不会有语法错，只会少内容）')
  console.log('（把上面这几个数记下来，改完再对一遍——对不上可能是截断，也可能真加了内容，真加了就把锚一起改）')
  process.exitCode = 0
  process.exit()
}

console.log(file + '：' + lines + ' 行 / ' + sections + ' 个注释头 / ' + oks + ' 处 ok / ' + fails + ' 处 fail')

let bad = 0
if (wants[0] && Number(wants[0]) !== lines) { bad++; console.log('✗ 行数不对：期望 ' + wants[0] + '，实际 ' + lines + '（差 ' + (lines - Number(wants[0])) + ' 行）') }
if (wants[1] && Number(wants[1]) !== sections) { bad++; console.log('✗ 注释头数不对：期望 ' + wants[1] + '，实际 ' + sections + '（少了 ' + (Number(wants[1]) - sections) + ' 个？）') }
if (wants.length) console.log(bad ? '（写回后比期望少，先别继续改——去比对快照）' : '（和你记的数一致）')
else console.log('（没给期望值，只报现状；下次改之前先把这几个数记下来）')
process.exitCode = bad ? 1 : 0
