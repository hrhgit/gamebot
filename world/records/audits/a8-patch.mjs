// a9 那格：**每一次 replace 之后单独核那一处**，而不是最后比一次 before。
// 一个动作的失败检查写成「整体变了没有」→ 只能抓「全都没发生」，抓不到「一半发生」。
// 用法：node records/audits/a8-patch.mjs <文件> <旧串文件> <新串文件> [<旧串2> <新串2> …]
//   它对**每一对**：先判旧串恰好出现 1 次 → 替换 → **立刻读回核新串在** → 再核旧串不在。
//   **任一处失败就停，并报第几处** —— 不继续做后面那些（否则屏幕上会同时有两个错）。
import { readFileSync, writeFileSync } from 'node:fs'

process.on('uncaughtException', e => {
  const st = (e?.stack ?? String(e))
  const m = /at .*?\.mjs:(\d+):\d+/.exec(st)
  console.error('✗ **这个脚本自己抛了**：' + (e?.message ?? e))
  console.error('   它在第 ' + (m ? m[1] : '?') + ' 行 —— **「有栈」说明它跑到了那一行，而栈不说「这一行是我拼错的」**（a18）')
  console.error('   **这一屏不是「世界的问题」，是「我这条工具写坏了」** —— 换世界不改它。')
  process.exitCode = 1
})

const [file, ...pairs] = process.argv.slice(2)
if (!file || pairs.length % 2 !== 0) {
  console.log('用法：a8-patch.mjs <文件> <旧串文件> <新串文件> [<旧串2> <新串2> …]')
  process.exitCode = 1
  process.exit()
}
let t = readFileSync(file, 'utf8')
const before = t
let done = 0
for (let k = 0; k < pairs.length; k += 2) {
  const n = k / 2 + 1
  const oldS = readFileSync(pairs[k], 'utf8').replace(/\n$/, '')
  const newS = readFileSync(pairs[k + 1], 'utf8').replace(/\n$/, '')
  // ① 事前：锚必须恰好出现 1 次
  const hits = t.split(oldS).length - 1
  if (hits !== 1) {
    console.log('✗ 第 ' + n + ' 处：旧串出现 ' + hits + ' 次（要求恰好 1 次）—— **这一处不动，后面的也不做**')
    console.log('   （a9：一个动作的失败检查写成「整体变了没有」，抓不到「一半发生」）')
    process.exitCode = 1
    process.exit()
  }
  t = t.replace(oldS, newS)
  // ② 事后：**立刻读回核这一处**
  if (!t.includes(newS)) {
    console.log('✗ 第 ' + n + ' 处：替换之后**新串不在** —— 这一处没生效')
    process.exitCode = 1
    process.exit()
  }
  // ③ 事后：旧串不该还在（若新旧有包含关系则跳过这条）
  if (oldS !== newS && !newS.includes(oldS) && t.includes(oldS)) {
    console.log('✗ 第 ' + n + ' 处：替换之后**旧串还在** —— 可能只换了一部分')
    process.exitCode = 1
    process.exit()
  }
  console.log('✓ 第 ' + n + ' 处：旧串恰好 1 次 → 换成新串 → **读回新串在、旧串不在**')
  done++
}
if (t === before) { console.log('✗ 整体没变 —— 一处都没生效'); process.exitCode = 1; process.exit() }
writeFileSync(file, t)
// ④ 落盘之后再读回一次（**这一句是 a1 的：恢复命令的下一句必须是读回来核对**）
const back = readFileSync(file, 'utf8')
console.log(back === t ? '✓ 逐处生效并落盘：' + done + ' 处' : '✗ 落盘之后读回来不一致')
if (back !== t) process.exitCode = 1