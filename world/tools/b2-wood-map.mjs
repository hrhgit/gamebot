import { readFileSync } from 'node:fs'
const places = JSON.parse(readFileSync('content/places.json','utf8')).places
const wood = places.filter(p => p.area === 'pinewood')
const byKey = new Map(wood.map(p => [`${p.x},${p.y}`, p]))
for (const p of wood) {
  const dirs = [['north',0,-1],['south',0,1],['east',1,0],['west',-1,0]]
  const links = dirs.map(([d,dx,dy]) => { const n = byKey.get(`${p.x+dx},${p.y+dy}`); return n ? `${d}→${n.name}` : '' }).filter(Boolean)
  console.log(`${p.name} (${p.x},${p.y}) : ${links.join(' · ')}`)
}
