import { readFileSync, writeFileSync } from 'node:fs'
const file = 'behaviors/world_props.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const entry of data.traits.stall.menu) {
  if (entry.does !== 'read_the_tax_paper') continue
  entry.shown_when = { fact: 'at($actor, loc:square_north)' }
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('shown_when 改成 $actor')
