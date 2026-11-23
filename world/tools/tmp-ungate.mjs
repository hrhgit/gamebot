import { readFileSync, writeFileSync } from 'node:fs'
const file = 'behaviors/world_props.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const entry of data.traits.stall.menu) {
  if (entry.does !== 'read_the_tax_paper') continue
  delete entry.shown_when
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
