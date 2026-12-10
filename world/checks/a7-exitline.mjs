/*
 * 验「失败时末行会说话」（a9 / a3 / a21 / a17）。
 *
 * 说明：本宿主禁止子进程（base 检查里也报 spawn EPERM），所以这里做**静态核对**，
 * 不冒充「我跑过子进程」。子进程版的验法留给有权限的宿主；本机手测结论记在 journal：
 * process.exit(1) 与未捕获 throw 两条路径上，exit 钩子里的 console.log 都打出来了。
 */
import { readFileSync } from 'node:fs'

const ok = m => console.log('✓ ' + m)
const fail = m => { console.error('✗ ' + m); process.exitCode = 1 }
process.on('exit', code => {
  if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ 是真的，别把这一屏读成通过')
})

const files = ['a7-market.mjs', 'a7-river.mjs', 'a7-lane.mjs', 'a7-chapel.mjs', 'a7-gates.mjs', 'a7-facts.mjs', 'a7-canary.mjs']
for (const file of files) {
  const text = readFileSync('checks/' + file, 'utf8')
  if (!text.includes("process.on('exit'")) { fail(file + ' 没有 exit 兜底（提前退出的路径上末行不会说话）'); continue }
  const from = text.indexOf("process.on('exit'")
  const hook = text.slice(from, text.indexOf('})', from) + 2)
  if (!hook.includes('console.log(')) { fail(file + ' 的 exit 兜底里没有 console.log（装了但不会打）'); continue }
  if (hook.includes('&& !')) { fail(file + ' 的 exit 兜底被一个「已打印」标记挡住（a17 那种装反了）'); continue }
  if (!text.includes('summary(') && !text.includes('检查通过')) { fail(file + ' 正常路径没有收尾那一行'); continue }
  ok(file + ' 有 exit 兜底、兜底里那句会打、正常路径也有收尾')
}
if (!process.exitCode) console.log('a7 exit 兜底检查通过：' + files.length + ' 份检查的失败路径末行都会说话（静态核对）。')
