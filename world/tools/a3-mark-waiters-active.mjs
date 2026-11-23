// 给两个"自己等不下去了就走"的人标 active：等船的女人（第 20 拍起身）、渡口的黄狗（第 28 拍进林子）。
// 两条 tick 规则都只搬人、只设事实，不出声，所以标了 active 也不会隔着半张地图说话。
// 定点插入，不整文件重写。
import { readFileSync, writeFileSync } from 'node:fs'

const path = 'content/people.json'
const lines = readFileSync(path, 'utf8').split(/\r?\n/)
const targets = ['char:waiting_woman', 'char:dog']
let added = 0
for (const id of targets) {
  const atIndex = lines.findIndex(line => line.includes(`"id": "${id}"`))
  if (atIndex < 0) throw new Error(`找不到 ${id}`)
  const block = lines.slice(atIndex, atIndex + 8)
  if (block.some(line => line.includes('"active"'))) continue
  const at = lines.findIndex((line, index) => index > atIndex && index < atIndex + 8 && line.includes('"at":'))
  if (at < 0) throw new Error(`${id} 的 at 行找不到`)
  lines.splice(at + 1, 0, '      "active": true,')
  added++
}
writeFileSync(path, lines.join('\n'), 'utf8')
const check = JSON.parse(readFileSync(path, 'utf8'))
for (const id of targets) {
  const person = check.characters.find(item => item.id === id)
  console.log(`${id} active=${person.active}`)
}
console.log(`加了 ${added} 处`)
