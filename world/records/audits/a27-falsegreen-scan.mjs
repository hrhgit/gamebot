
import { readdirSync, readFileSync } from 'node:fs'
const files = readdirSync('checks').filter(n => n.endsWith('.mjs'))
let pureStrings = 0, globalGuards = 0, hardcodedPass = 0
const samples = []
for (const f of files) {
  const src = readFileSync('checks/' + f, 'utf8')
  // 纯字符串 ok()
  const pures = [...src.matchAll(/\b(ok|__ok)\(\s*'([^']*)'\s*\)/g)]
  pureStrings += pures.length
  if (pures.length) samples.push(f + ' 纯字符串 ok: ' + pures.length)
  // if (!problems.length) ok / check 后面紧跟
  const g = [...src.matchAll(/if\s*\(\s*!?problems\.length\s*\)\s*\{?[^\n]{0,60}(ok|__ok)\(/g)]
  globalGuards += g.length
  if (g.length) samples.push(f + ' 全局守卫 ok: ' + g.length)
  // 写死的「通过」在字符串里且不在 if 分支里（粗判）
  const h = [...src.matchAll(/console\.log\(\s*'[^']*检查通过[^']*'/g)]
  hardcodedPass += h.length
}
console.log('分母：checks/ 下 ' + files.length + ' 个 .mjs')
console.log('① 纯字符串 ok()（打印当验证）：' + pureStrings + ' 处')
console.log('② if(!problems.length) ok(...)（全局守卫）：' + globalGuards + ' 处')
console.log('③ console.log 里写「检查通过」：' + hardcodedPass + ' 处（不一定是问题——要看它在 if 的哪一支）')
console.log('')
console.log(samples.slice(0, 15).join('\n'))
