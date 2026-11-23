import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const nights = {
  'loc:lake_shingle': '石滩在夜里泛白，石头缝里的水亮一道暗一道。有一块石头是湿的，边上积着一小滩没干的水——不像湖水漫上来的，倒像有人站在这儿滴下来的。',
  'loc:market_west': '摊子收了，簸箕倒扣着压在墙根。有一处地面是干的，摆过草捆的印子还在，草屑散在四周，风一过就挪一点。',
  'loc:city_gate_south': '城门洞里比外面暖一点。门楼底下那盏灯只照到墙根一圈，地上有一块坐惯了的痕迹，边缘磨得发亮。门开着一条缝，缝外的路比门里黑。',
  'loc:city_inn': '窗上还亮着两盏，窗台底下的雪水化了又冻，结了一层薄壳。门里有人在说话，声音压得很低，说一句，停很久。',
  'loc:castle_kitchen': '灶里压着火，锅盖边上冒白汽。案板是湿的，刀放回刀架上，柄朝外——刚有人用过。',
  'loc:city_fountain': '喷泉在夜里还在响，水声比白天清楚。池底沉着几枚铜板，其中有一枚立着，没有倒。',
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
console.log(`补了 ${n} 处`)
