import { readFileSync } from 'node:fs'
// 用法：node .team/a2-check-change.mjs <文件> <字面量>
// 与写入用同一个字面量——「取和验用同一个变量」，不存在「我背错」
const [file, needle] = process.argv.slice(2)
const s = readFileSync(file, 'utf8')
console.log((s.includes(needle) ? '✓ 改动在文件里' : '✗ 改动没进去') + ' :: ' + needle.slice(0, 20) + ' @ ' + file)
process.exitCode = s.includes(needle) ? 0 : 1
