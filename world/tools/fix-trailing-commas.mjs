import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/characters.json'
const raw = readFileSync(file, 'utf8')
const lines = raw.split('\n')
let fixed = 0
for (let i = 0; i < lines.length - 1; i++) {
  const line = lines[i].replace(/\r$/, '')
  if (!line.trimEnd().endsWith(',')) continue
  if (lines[i + 1].trim() !== '}') continue
  if (!/^\s+"[a-zA-Z_]+":/.test(line)) continue
  lines[i] = lines[i].replace(/,\r?$/, lines[i].endsWith('\r') ? '\r' : '')
  fixed++
}
writeFileSync(file, lines.join('\n'), 'utf8')
console.log(`去掉尾逗号 ${fixed} 处`)
