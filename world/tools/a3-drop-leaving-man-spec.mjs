import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/read_reactions2.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const before = file.reactions.length
// 老周这条现在由 b3 的 branch_ledger 规则负责（读告示那一拍开口）。同一句话留在两处会重复，删掉 spec。
file.reactions = file.reactions.filter(item => !(item.item === 'item:village_notice' && item.who === 'char:leaving_man'))
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('read_reactions2: ' + before + ' → ' + file.reactions.length)
