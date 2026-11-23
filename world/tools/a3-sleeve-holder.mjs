import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/items.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const sleeve = file.items.find(item => item.id === 'item:torn_sleeve')
// 燕在水里卷着：不摆在"地上有"里，但 build 要求它有归属——挂在河滩这一格上。
delete sleeve.at
sleeve.holder = 'loc:riverbank_down'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(JSON.stringify(sleeve))
