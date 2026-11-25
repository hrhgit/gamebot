
import fs from 'node:fs'
const p = 'behaviors/world_props.json'
const doc = JSON.parse(fs.readFileSync(p, 'utf8'))
const w = doc.actions.wade
w.outcomes.success.changes = [
  { set: 'at', of: '$actor', to: 'loc:lake_island' },
  { set: 'holder', of: 'item:lake_water', to: null },
  { now: 'waded_to_island(player)' },
  { add: 'agility', of: 'player', by: 1, once: 'water_legs' }
]
w.outcomes.partial.changes = [
  { set: 'at', of: '$actor', to: 'loc:lake_island' },
  { set: 'holder', of: 'item:lake_water', to: null },
  { now: 'waded_to_island(player)' },
  { now: 'lake_noticed_you(player)' },
  { add: 'agility', of: 'player', by: 1, once: 'water_legs' }
]
fs.writeFileSync(p, JSON.stringify(doc, null, 2) + '\n')
console.log('success', JSON.stringify(w.outcomes.success.changes))
console.log('partial', JSON.stringify(w.outcomes.partial.changes))
