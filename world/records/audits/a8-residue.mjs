// a9/a1 第③层：**全库扫「旧版本才有的片段」** —— 判「有没有哪一处被漏掉」。
// ① 事前判锚恰好 1 次 / ② 事后判这一处改了 —— **这两层只看我改的那一处**。
// ③ 才抓「我改了 7 份而漏了 2 份」。
//
// ⚠ 前提**（a1 说的）：挑的片段要【不会在新版本里自然出现】，否则一直报假阳性。
//   他挑的都是完整短句，不是关键词。
//
// 用法：node records/audits/a8-residue.mjs <片段1> [<片段2> …]
//   它扫 records/audits/*.mjs + checks/a8-*.mjs（**我这片所有我写的脚本**），报每一处命中。
import { readFileSync, readdirSync } from 'node:fs'

process.on('uncaughtException', e => {
  const st = (e?.stack ?? String(e))
  const m = /at .*?\.mjs:(\d+):\d+/.exec(st)
  console.error('✗ **这个脚本自己抛了**：' + (e?.message ?? e))
  console.error('   它在第 ' + (m ? m[1] : '?') + ' 行 —— **「有栈」说明它跑到了那一行，而栈不说「这一行是我拼错的」**（a18）')
  console.error('   **这一屏不是「世界的问题」，是「我这条工具写坏了」** —— 换世界不改它。')
  process.exitCode = 1
})

const frags = process.argv.slice(2)
if (!frags.length) {
  console.log('用法：a8-residue.mjs <片段1> [<片段2> …]')
  console.log('  ⚠ 片段要挑【不会在新版本里自然出现】的完整短句，否则会一直报假阳性（a1）')
  process.exitCode = 1
  process.exit()
}

// ⚠ 真错（反事实抓到的）：我原来只扫 `a8-` 前缀的文件 —— **而我的临时副本叫 `tmp-a8-*.mjs`，
//   于是「种一个旧片段」的反事实扫不到它。** 而真残留也可能出在那些文件里。
//   现在扫**所有** .mjs（除了 tmp-* 副本，它们是我造的反事实，不该算进正式面）。
const targets = [
  ...readdirSync('records/audits').filter(f => f.endsWith('.mjs') && !f.startsWith('tmp-')).map(f => 'records/audits/' + f),
  ...readdirSync('checks').filter(f => f.endsWith('.mjs') && !f.startsWith('tmp-')).map(f => 'checks/' + f),
]
let bad = 0, scanned = 0
for (const f of targets) {
  let t = ''
  try { t = readFileSync(f, 'utf8') } catch { continue }
  scanned++
  for (const frag of frags) {
    if (!t.includes(frag)) continue
    // 报行号
    const line = t.split('\n').findIndex(l => l.includes(frag)) + 1
    console.log('✗ ' + f + ':' + line + ' —— 还留着「' + frag + '」')
    bad++
  }
}
console.log('')
console.log(bad
  ? '✗ 有 ' + bad + ' 处旧片段残留（扫了 ' + scanned + ' 份）—— **这是「半截失败」：改了的地方改了，而没改的地方还留着旧版本**'
  : '✓ 旧片段 0 处残留（扫了 ' + scanned + ' 份，' + frags.length + ' 个片段）—— **① 事前 / ② 事后只看我改的那一处，而这一层看的是「有没有哪一处被漏掉」**')
process.exitCode = bad ? 1 : 0