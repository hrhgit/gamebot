
import { readFileSync } from 'node:fs'
const places = JSON.parse(readFileSync('content/places.json','utf8')).places
for (const id of ['loc:south_field_n1','loc:south_field_n2','loc:south_field_paddy','loc:south_field_n3','loc:south_field_n4','loc:south_field_s1','loc:south_field_s2','loc:south_field_s4','loc:south_field_s6']) {
  const p = places.find(x=>x.id===id)
  console.log('### ' + p.name + ' ' + id)
  console.log('traits: ' + JSON.stringify(p.traits ?? []))
  console.log('desc: ' + JSON.stringify(p.desc, null, 0))
  console.log('wait: ' + JSON.stringify(p.wait ?? []))
}
