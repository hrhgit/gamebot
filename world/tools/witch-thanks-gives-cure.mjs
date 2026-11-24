import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/characters.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
let hit = 0
for (const rule of data.rules) {
  if (!rule.id?.startsWith('thanks_witch')) continue
  const cure = 'knows(player, secret:ritual_cure)'
  const then = rule.then ??= []
  const conditions = rule.if ??= []
  if (!conditions.some(condition => condition.fact === `not ${cure}`)) {
    conditions.push({ fact: `not ${cure}` })
    hit++
  }
  if (!then.some(effect => effect.now === cure)) then.push({ now: cure })
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`给 ${hit} 条女巫道谢规则加了首次解法条件`)
