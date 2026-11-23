import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/items.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const before = data.items.length
data.items = data.items.filter(item => item.id !== 'item:tax_paper')
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`${before} → ${data.items.length} 件`)
