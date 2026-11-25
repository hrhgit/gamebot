
import fs from 'node:fs'
const j = JSON.parse(fs.readFileSync('content/places.json','utf8'))
const want = new Set(["loc:road_south_end","loc:road_west_grass","loc:road_west_pit","loc:road_dry_willow","loc:road_river_rocks","loc:road_river_willows","loc:east_bank_reeds","loc:east_bank_track","loc:caravan_old_camp","loc:east_bank_wharf"])
for (const p of j.places) {
  if (!want.has(p.id)) continue
  console.log('## ' + p.id + '  ' + p.name + '  traits=' + JSON.stringify(p.traits||[]))
  for (const k of ['first','after','night','history']) if (p.desc?.[k]) console.log('  ' + k + ': ' + p.desc[k])
  if (p.wait) console.log('  wait: ' + p.wait.join(' | '))
  if (p.props) console.log('  props: ' + p.props.join(','))
}
