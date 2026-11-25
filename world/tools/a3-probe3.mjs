
import fs from 'node:fs'
const j = JSON.parse(fs.readFileSync('data/world/10_locations.json','utf8'))
const want = ['loc:road_south_end','loc:road_west_grass','loc:road_west_pit','loc:road_dry_willow','loc:road_river_rocks','loc:road_river_willows','loc:east_bank_reeds','loc:caravan_old_camp','loc:east_bank_track','loc:east_bank_wharf']
for (const id of want) {
  const p = j.locations[id]
  console.log(id, JSON.stringify(p.traits || []))
}
