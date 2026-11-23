import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/items.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const item of data.items) {
  if (item.id !== 'item:tax_paper') continue
  item.holder = 'item:stall_table'
  delete item.at
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('税单放在摊子底下（holder = item:stall_table）')
