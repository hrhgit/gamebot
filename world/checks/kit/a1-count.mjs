/*
 * 改文件之前先看一眼：这句「锚」在文件里出现在哪儿？
 * 用法：node checks/kit/a1-count.mjs <文件> "<锚>"
 *
 * 它不判对错 —— 「同一句文案出现两份」本身是正常的（不同节对相似局面写相似的断言）。
 * 它只回答一件事：我要改的那一处，在这几处里的哪一处？
 * 因为 replace 只会改第一份，而改错的那一份可能语法正确、逻辑错（a1 的 F 格）。
 */
import { readFileSync } from 'node:fs'

const [file, anchor] = process.argv.slice(2)
if (!file || anchor === undefined) { console.error('用法：node checks/kit/a1-count.mjs <文件> "<锚>"'); process.exit(2) }
const text = readFileSync(file, 'utf8')
const parts = text.split(anchor)
const n = parts.length - 1
const lines = []
let cursor = 0
for (let i = 0; i < parts.length - 1; i++) {
  cursor += parts[i].length
  lines.push(text.slice(0, cursor).split('\n').length)
}
if (n === 0) {
  console.log('✗ 0 次 —— 改成不存在的锚，replace 会静默返回原串，而你看到的是「改完了」')
  process.exitCode = 1
} else if (n === 1) {
  console.log('1 次（行 ' + lines[0] + '）—— 只有一处，改它')
} else {
  console.log(n + ' 次（行 ' + lines.join(', ') + '）—— 你要改的是哪一处？replace 只会改第一份')
  for (const line of lines) console.log('  行 ' + line + '：' + text.split('\n')[line - 1].trim().slice(0, 100))
}
