import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/items.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const sleeve = file.items.find(item => item.id === 'item:torn_sleeve')
// 袖子在水里卷着，不在滩上——不能让它先在"地上有"里露出来。
delete sleeve.at
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('袖子不再摆在地上')
