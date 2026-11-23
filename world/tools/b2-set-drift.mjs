import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/branch_deserter.json'
const doc = JSON.parse(readFileSync(path, 'utf8'))
const rule = doc.rules.find(r => r.id === 'he_moves_deeper_while_nobody_comes')
const step = rule.if.find(f => f.compare === 'step')
step.to = 120
writeFileSync(path, JSON.stringify(doc, null, 2) + '\n', 'utf8')
console.log('漂移阈值：' + step.to)
