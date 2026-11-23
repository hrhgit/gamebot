import { readFileSync } from 'node:fs'
const places = JSON.parse(readFileSync('content/places.json', 'utf8')).places
const windows = new Map()
for (const place of places) {
  const texts = []
  if (typeof place.desc === 'string') texts.push(place.desc)
  else for (const key of ['first', 'after', 'night', 'history']) if (place.desc?.[key]) texts.push(place.desc[key])
  for (const line of place.wait ?? []) texts.push(line)
  const seen = new Set()
  for (const text of texts) {
    for (let i = 0; i + 6 <= text.length; i++) {
      const chunk = text.slice(i, i + 6)
      if (/[，。、；：「」（）—…]/.test(chunk)) continue
      if (seen.has(chunk)) continue
      seen.add(chunk)
      const list = windows.get(chunk) ?? []
      list.push(place.id)
      windows.set(chunk, list)
    }
  }
}
const shared = [...windows.entries()].filter(([, ids]) => new Set(ids).size >= 3)
shared.sort((a, b) => new Set(b[1]).size - new Set(a[1]).size)
console.log(`出现在 3 格以上的六字片段：${shared.length}`)
for (const [chunk, ids] of shared.slice(0, 12)) console.log(`  「${chunk}」 x${new Set(ids).size}`)
