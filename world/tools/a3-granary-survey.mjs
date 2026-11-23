import { readFileSync } from 'node:fs'
const places = JSON.parse(readFileSync('content/places.json', 'utf8')).places
const items = JSON.parse(readFileSync('content/items.json', 'utf8')).items
console.log('地方名里有仓/廪/粮的：')
for (const p of places) if (/仓|廪|粮/.test(p.name)) console.log(`  ${p.id} | ${p.name} (${p.area})`)
console.log('东西名里有仓/粮/粟/麦的：')
for (const i of items) if (/仓|粮|粟|麦|谷/.test(i.name)) console.log(`  ${i.id} | ${i.name} | ${i.at ?? i.holder}`)
console.log('银冠城/城堡的地方：')
for (const p of places) if (p.area === 'city' || p.area === 'castle') console.log(`  ${p.id} | ${p.name}`)
