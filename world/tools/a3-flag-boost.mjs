import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/story_flag.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const where = {
  'char:child_ti': 'loc:village_road_fork',
  'char:cooper': 'loc:cooper',
  'char:innkeeper': 'loc:inn',
  'char:leaving_man': 'loc:village_road_north',
}
for (const rule of data.rules) {
  if (rule.when.heard) { rule.when = { saw: '$who: look(on=$self)' } }
  const place = where[rule.who]
  if (!place) continue
  if (!(rule.if ?? []).some(cond => cond.fact === `at($self, ${place})`)) {
    rule.if = [{ fact: `at($self, ${place})` }, ...(rule.if ?? [])]
  }
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('每条多一个"他就在那儿"的条件')
