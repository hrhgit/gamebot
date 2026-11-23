import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/characters.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const before = file.rules.length
file.rules = file.rules.filter(rule => rule.id !== 'read_reaction_south_gate_notices')
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('characters.json: ' + before + ' → ' + file.rules.length)
