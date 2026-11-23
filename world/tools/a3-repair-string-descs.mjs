// 修我刚才闯的祸：有 9 个地方的 desc 本来是**一句话**（字符串），我又把夜景展开贴进去，
// 结果字符串被展开成了 {"0": "半", "1": "条", ...}。这里把字符按顺序拼回去，恢复成
// desc: { first: <那句话>, night: <新写的夜景> }，其余地方不动。
import { readFileSync, writeFileSync } from 'node:fs'

const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const fixed = []
for (const place of file.places) {
  const desc = place.desc
  if (!desc || typeof desc !== 'object' || Array.isArray(desc)) continue
  const keys = Object.keys(desc)
  if (!keys.includes('0')) continue
  const ordered = keys.filter(key => /^\d+$/.test(key)).sort((a, b) => Number(a) - Number(b))
  const sentence = ordered.map(key => desc[key]).join('')
  const night = desc.night
  place.desc = night ? { first: sentence, night } : { first: sentence }
  fixed.push(`${place.id}（${sentence.length} 字）`)
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(`修回 ${fixed.length} 处：`)
for (const line of fixed) console.log('  ' + line)
