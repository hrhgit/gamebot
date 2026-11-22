// 修一次事故：add-second-look-texts 的"已经有 text 就跳过"只看了 desc 前面，
// 而 text 一般在 desc 后面——于是它把 18 件又插了一遍，同一个对象里出现了两个 "text"。
// JSON 允许重复键（最后一条生效），所以它不报错，只有人看得出来。
//
// 这一段：逐件数 "text" 出现的次数，多于一次就只留最后一个。
import { readFileSync, writeFileSync } from 'node:fs'

const file = 'content/items.json'
const text = readFileSync(file, 'utf8')
const lines = text.split('\n')
const out = []
let currentId = null
let group = []

function flush() {
  if (!group.length) return
  const indices = []
  group.forEach((line, index) => {
    if (/^\s*"text":/.test(line)) indices.push(index)
  })
  if (indices.length > 1) {
    // 从后往前删，只留最后一条；删的时候注意前一条的逗号（后面还有别的属性就保留逗号）
    for (const index of indices.slice(0, -1)) {
      const isLast = index === group.length - 1
      if (!isLast) group[index] = null // 直接抹掉这一行
      else group[index - 1] = group[index - 1]?.replace(/,$/, '')
    }
    duplicates.push(`${currentId}（${indices.length} 次）`)
  }
  for (const line of group) if (line !== null) out.push(line)
  group = []
}

const duplicates = []
for (const line of lines) {
  const idMatch = /^\s*"id": "([^"]+)",$/.exec(line)
  if (idMatch) {
    flush()
    currentId = idMatch[1]
  }
  group.push(line)
}
flush()

const joined = out.join('\n')
JSON.parse(joined) // 先验再写
writeFileSync(file, joined, 'utf8')
console.log(duplicates.length ? `去重 ${duplicates.length} 件：${duplicates.join('、')}` : '没有重复的 text')
