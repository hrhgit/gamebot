import { readFileSync } from 'node:fs'
const items = JSON.parse(readFileSync('content/items.json', 'utf8')).items
for (const item of items) if (/旗|杆/.test(item.name) || /flag/.test(item.id)) console.log(`${item.id} | ${item.name} | traits=${(item.traits ?? []).join(',')} | at=${item.at ?? item.holder}`)
const people = JSON.parse(readFileSync('content/people.json', 'utf8')).characters
for (const person of people) if (/小蒂|老周|玛尔塔|恩德|洛可/.test(person.name)) console.log(`${person.id} | ${person.name} | ${person.at}`)
const rules = JSON.parse(readFileSync('rules/characters.json', 'utf8')).rules
console.log('--- 旗相关的规则 ---')
for (const rule of rules) {
  const text = JSON.stringify(rule)
  if (text.includes('旗')) console.log(`${rule.id} | who=${rule.who}`)
}
