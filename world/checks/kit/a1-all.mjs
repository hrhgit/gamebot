/*
 * a1 的全量跑：把【全库的检查】跑一遍，而不只是我那 15 份。
 *
 * 起因（2026-12-05 晚，a6 提的）：
 *   它加了一处新内容，只跑了同一个分件的检查（a6-field.mjs），
 *   而红的是别人的检查（我的 a1-keys）—— 而且 maintainer 在面板上先看见的。
 *   它那句话是：
 *     【改完 → 跑 a6-field → 跑 a1-keys → 跑全五份。不是跑「相关的那一份」。
 *       因为你改的那一处，永远不是它影响的那一处。】
 *
 * 而我自己这一夜也犯过同一类：改了 ask_wait_letter 的条件，
 * 幸好顺手跑了 a1-keys，才发现那条知识从「只写不读」变成了「有读者」。
 *
 * 【为什么不用子进程】：这台机器的沙箱禁止 spawn（EPERM）。
 * 所以用同进程 import：读一份、记下它的 process.exitCode、复位、再读下一份。
 *
 * 【argv 必须在 import 前清空】—— 这是第一版踩到的坑：
 *   我传 `node checks/kit/a1-all.mjs a1-` 时，那个 `a1-` 还在 process.argv[2] 里，
 *   于是 a1-keys.mjs 把它当成了「换扫描目录」，去 scandir 一个叫 a1- 的目录 → ENOENT。
 *   所以每读一份之前要把 argv 压成只剩两项。
 *
 * 它守不住的：
 *   · 它判不了「内容对不对」，只判「那些检查各自的断言过不过」
 *   · 同进程意味着模块缓存共享：一份检查改了全局状态，可能影响下一份
 *     （实测目前没有；但这是这一版和子进程版的差异，写在这里）
 *   · 它不做超时控制
 */
import { readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const SKIP = new Set(['kit', 'lib'])
const files = readdirSync('checks')
  .filter(f => f.endsWith('.mjs'))
  .filter(f => !SKIP.has(f.replace(/\.mjs$/, '')))
  .filter(f => !f.startsWith('_'))
  .sort()

const only = process.argv[2]
const run = only ? files.filter(f => f.includes(only)) : files
const realArgv = [...process.argv]

if (!run.length) {
  console.error('✗ 一个检查都没匹配到（未跑，不算通过）：参数是 ' + JSON.stringify(only))
  process.exitCode = 1
} else {
  console.log('· 跑 ' + run.length + ' 份检查（checks/*.mjs，跳过 kit/ 与 lib/）')
  const t0 = Date.now()
  const bad = []
  for (const f of run) {
    // argv 清到底：只留 node 和文件名，否则任何读 argv[2] 的检查都会把过滤词当参数
    process.argv.length = 0
    process.argv.push(realArgv[0], realArgv[1])
    process.exitCode = 0
    let threw = null
    try { await import(pathToFileURL(process.cwd() + '/checks/' + f).href + '?run=' + Date.now()) }
    catch (error) { threw = error }
    const code = threw ? 1 : (process.exitCode ?? 0)
    process.exitCode = 0
    if (code === 0) continue
    bad.push({ f, code })
    console.log('  ✗ ' + f + (threw ? '（抛了：' + String(threw.message).slice(0, 80) + '）' : '（exitCode 1）'))
  }
  process.argv.length = 0
  process.argv.push(...realArgv)
  const sec = ((Date.now() - t0) / 1000).toFixed(1)
  if (!bad.length) {
    console.log('✓ 全部 ' + run.length + ' 份 exit=0（' + sec + ' 秒）——【守不住】这只能证明「那些检查各自的断言过了」，不能证明内容对；别人此刻正在改文件时，也不在它的射程里')
  } else {
    console.error('✗ ' + bad.length + ' / ' + run.length + ' 份红（' + sec + ' 秒）：' + bad.map(b => b.f).join('、'))
    console.error('  【改一处，永远不是它影响的那一处】—— 红的那份可能不是你改的那个文件')
    process.exitCode = 1
  }
}
