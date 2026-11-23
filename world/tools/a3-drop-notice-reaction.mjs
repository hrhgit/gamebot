import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/read_reactions.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const before = file.reactions.length
file.reactions = file.reactions.filter(item => item.item !== 'item:south_gate_notices')
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('去掉 ' + (before - file.reactions.length) + ' 条')
