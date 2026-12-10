
import { readFileSync } from 'node:fs'
for (const file of ['checks/a27-shore.mjs', 'checks/a27-moon.mjs']) {
  const src = readFileSync(file, 'utf8')
  const lines = src.split('\n')
  const bad = []
  lines.forEach((line, i) => {
    const m = line.match(/\bok\(/)
    if (!m) return
    // ok 前面如果紧邻 if 或三元且没有比较，可疑
    if (/if\s*\(\s*!/.test(line) || /\?/.test(line)) bad.push((i + 1) + ': ' + line.trim())
  })
  console.log(file + '：可疑的 ok() 调用 ' + bad.length + ' 处')
  bad.forEach(b => console.log('  ' + b))
}
