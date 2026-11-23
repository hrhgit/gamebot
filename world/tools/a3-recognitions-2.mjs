import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/characters.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const keep = new Set(['smith_wants_the_whetstone'])
for (const rule of data.rules) {
  if (!rule.id.startsWith('smith_wants_the_whetstone') && !rule.id.startsWith('watchman_reads') &&
      !rule.id.startsWith('priest_turns') && !rule.id.startsWith('hunter_smells') &&
      !rule.id.startsWith('ferryman_knows') && !rule.id.startsWith('frog_asks')) continue
  const itemFact = (rule.if ?? []).find(cond => typeof cond.fact === 'string' && cond.fact.startsWith('holder('))
  if (!itemFact) continue
  const item = itemFact.fact.match(/holder\((item:[a-z_]+), player\)/)[1]
  rule.when = { saw: `$who: give(to=$self, thing=${item})` }
  rule.if = (rule.if ?? []).filter(cond => cond !== itemFact)
  if (!keep.has(rule.id)) {
    rule.then = [...rule.then, { set: 'holder', of: item, to: '$actor' }]
  }
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('六条改成"他拿过去看了一眼"')
