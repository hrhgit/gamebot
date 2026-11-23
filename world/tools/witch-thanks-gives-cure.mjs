import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/characters.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
let hit = 0
for (const rule of data.rules) {
  if (!rule.id?.startsWith('thanks_witch')) continue
  const then = rule.then ?? []
  if (then.some(effect => effect.now === 'knows(player, secret:ritual_cure)')) continue
  then.push({ now: 'knows(player, secret:ritual_cure)' })
  rule.then = then
  hit++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`给 ${hit} 条女巫道谢规则加了「她知道的那句」`)
