import { readFileSync, writeFileSync } from 'node:fs'
const file = 'behaviors/world_props.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const trait of Object.values(data.traits)) {
  if (typeof trait.meaning === 'string' && trait.meaning.includes('跟他说一声')) {
    trait.meaning = '有门房守着的一道门。站在这儿只能朝门洞里说一声'
  }
  for (const entry of trait.menu ?? []) {
    if (entry.label === '跟门房说一声') entry.label = '朝门洞里说一声'
  }
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('标签和 meaning 都改成"门洞里"')
