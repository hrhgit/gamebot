import { readFileSync, readdirSync } from 'node:fs'
const people = JSON.parse(readFileSync('content/people.json', 'utf8')).characters
const counts = new Map()
for (const file of readdirSync('rules').filter(f => f.endsWith('.json'))) {
  const data = JSON.parse(readFileSync(`rules/${file}`, 'utf8'))
  for (const rule of data.rules ?? []) {
    if (!rule.who?.startsWith('char:')) continue
    if (/^(voice_|greet_|thanks_|read_reaction_|hands_|after_)/.test(rule.id)) continue
    counts.set(rule.who, (counts.get(rule.who) ?? 0) + 1)
  }
}
const rows = people.map(person => ({ name: person.name, id: person.id, at: person.at, n: counts.get(person.id) ?? 0 }))
rows.sort((a, b) => a.n - b.n)
console.log('只有 0–2 条自己规则的：')
for (const row of rows.filter(row => row.n <= 2)) console.log(`  ${row.n}  ${row.name}  (${row.at})`)
console.log(`\n共 ${rows.length} 人；0 条 ${rows.filter(r => r.n === 0).length}，<=2 条 ${rows.filter(r => r.n <= 2).length}，中位 ${rows[Math.floor(rows.length / 2)].n}`)
