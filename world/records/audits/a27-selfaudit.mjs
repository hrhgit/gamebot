
import { readFileSync } from 'node:fs'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
// 按 a9 最新那三条，自查我自己分件：
// ① 我写的每个键，有没有人读（跨全库）？
// ② 没人读的那些，是在几个情况下被写（常量 vs 状态）？
const mine = JSON.parse(readFileSync('content/parts/a27-lake-north.json','utf8'))
const keys = new Set()
const walk = (node) => {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) { node.forEach(walk); return }
  for (const [k, v] of Object.entries(node)) {
    if (['now','learn'].includes(k) && typeof v === 'string') keys.add(v.replace(/^not /,''))
    walk(v)
  }
}
walk(mine.menus)
// 全库谁读它们
const parts = readdirSync('content/parts').filter(n=>n.endsWith('.json'))
const allText = []
for (const n of parts) { try { allText.push([n, readFileSync(join('content/parts', n),'utf8')]) } catch {} }
allText.push(['world.json', readFileSync('content/world.json','utf8')])
for (const key of keys) {
  const plain = key.replace(/^appearance:/,'')
  const readers = allText.filter(([n, t]) => n !== 'a27-lake-north.json' && (t.includes('"' + key + '"') || t.includes('"' + plain + '"'))).map(([n]) => n)
  console.log((readers.length ? 'READ  ' : 'DARK  ') + key + (readers.length ? '  ← ' + readers.join(', ') : '  ← 全库无人读（除我）'))
}
