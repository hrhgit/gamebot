
import { readFileSync } from 'node:fs'
const places = JSON.parse(readFileSync('content/places.json','utf8')).places
const areas = ['road','east_bank']
for (const a of areas) {
  const list = places.filter(p=>p.area===a)
  console.log('======== ' + a + ' ' + list.length)
  for (const p of list) {
    console.log('### ' + p.name + ' ' + p.id + '  traits=' + JSON.stringify(p.traits ?? []))
    console.log('  first: ' + (typeof p.desc==='string'?p.desc:p.desc.first))
    console.log('  wait: ' + JSON.stringify(p.wait ?? []))
  }
}
