import { readFileSync, writeFileSync } from 'node:fs'
const file = 'behaviors/world_props.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const trait of Object.values(data.traits)) {
  for (const entry of trait.menu ?? []) {
    if (entry.label === '朝门洞里说一声') entry.label = '跟门房说一声'
  }
  if (typeof trait.meaning === 'string' && trait.meaning.includes('朝门洞里说一声')) {
    trait.meaning = '有门房守着的一道门。站在这儿只能隔着门洞说一声'
  }
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('标签恢复成「跟门房说一声」')
