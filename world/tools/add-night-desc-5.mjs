import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const nights = {
  'loc:cave_hall': '洞里比外面暖，也比外面静。只有水从顶上某一处滴下来，滴在什么铁器上面，响一声。',
  'loc:cave_deep': '深处一点风都没有，火把的影子贴在石壁上不动。靠墙那块石板上有刻痕，夜里得用手摸才认得出笔画。',
  'loc:lake_altar': '平石在夜里发白，两个浅窝里各积着一点水，反着很小的一块天。风过来的时候，那两块天在动。',
  'loc:lake_steps': '水下的石阶在夜里只剩一道深的黑，一级压着一级往下。刻字的地方反光，像有人用湿手在上面抹过。',
  'loc:south_lane_w1': '钉死的门在夜里更暗，钉子反出来的一点光聚成一排。门缝里没有风出来，也没有声音。',
  'loc:queen_chamber': '窗外的光落在空椅子上，一寸一寸地移。桌上那支蜡烛早烧完了，烛泪在夜里看不出颜色，只看出形状。',
  'loc:swamp_wreck': '沉船在夜里像一段倒下的树。舱口那盏灯还亮着，照见水面上一层薄薄的油光，绕开船身。',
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
