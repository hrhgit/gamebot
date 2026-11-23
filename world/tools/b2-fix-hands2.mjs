import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/branch_deserter.json'
const doc = JSON.parse(readFileSync(path, 'utf8'))
const rule = doc.rules.find(one => one.id === 'hands_deserter_in_the_yard')
rule.if = [{ fact: 'feels($self, $mood)' }, { fact: 'at(char:deserter, loc:castle_outer)' }]
writeFileSync(path, JSON.stringify(doc, null, 2) + '\n', 'utf8')
console.log('补上 $mood 的来源')
