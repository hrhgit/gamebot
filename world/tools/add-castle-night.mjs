import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const nights = {
  'loc:castle_corridor': '走廊里只靠墙上的两盏灯，灯之间是暗的。地上有一条被脚步磨亮的中线，一直通到大厅那头。',
  'loc:castle_tower_stairs': '塔梯上一盏灯都没有，只有上面某层漏下来的一点光。扶手是凉的，摸得到一层薄灰。',
}
let n = 0
for (const place of data.places) {
  const night = nights[place.id]
  if (!night) continue
  if (typeof place.desc === 'string') place.desc = { first: place.desc, night }
  else place.desc = { ...place.desc, night }
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`补了 ${n} 处城堡内部夜景`)
