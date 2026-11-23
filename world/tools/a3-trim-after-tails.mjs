import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
// 读者反馈（player_reaction 两次）：破折号后面那句"所以……"是作者在玩家耳边报答案。
// 地方的第二层只留"第二次看见的东西"，把推断留给玩家。
const fixes = {
  'loc:road_1': '塌了用碎石填过那一段，石缝里长出了草。',
  'loc:road_2': '风口的草被吹断了几根，断口朝南。',
  'loc:road_dry_willow': '枯柳里塞的干草被掏空了一半，剩下的压得很紧。',
  'loc:pinewood_mouth': '林口那些被咬断的木头，断口都朝外。',
  'loc:pinewood_fallen': '倒木被抓掉的那块树皮露出了白木，颜色还没变深。',
  'loc:pinewood_deep': '那个能看见天的亮口子，比人窄。',
  'loc:pinewood_camp': '杆子上被绳子勒出的印有深有浅。',
  'loc:barrow_slope': '贴地的草被踩出一条上坡的道，草茎都折向同一边。',
  'loc:barrow_trench': '沟底那些生锈的东西是矛头和扣子，排得不整齐。',
  'loc:barrow_graves': '土堆还是那些。有一处新翻的土，很小，上面压着一块石。',
  'loc:bridge_span_n': '栏杆断口露出的石头是白的，还没被雨染深。缝里的草被踩倒了几根。',
  'loc:east_bank_reeds': '苇子那条压出来的道上，有一处被压得更低。',
  'loc:track_fork_lake': '往东那条小路上的草倒的方向不对，是从里面往外倒的。',
  'loc:caravan_old_camp': '火圈是四块石头围的，石头被熏黑的一面都朝里。地上有一层压平的草，草压出的形状是四四方方的一间。',
  'loc:lake_altar': '那两个浅窝里都积着水，水是一样深的。石头有一侧被磨得更光。',
  'loc:south_track_north': '指路的树枝有几根换过位置，断口还是白的。',
  'loc:swamp_reeds': '枯苇里那条压出来的道上有一道更深的印子，比别处宽。',
  'loc:swamp_float': '草皮上那圈压痕边缘的草没有断。',
  'loc:market_west': '布摊的绳子中间打过三个结，打法一模一样。',
  'loc:castle_outer': '石头缝里的灰扫得很齐，扫帚印一条一条平行。',
  'loc:castle_stables': '空着那一格的门框上有一道绳印。草料槽里剩下的是底下那层碎的。',
  'loc:castle_tower_stairs': '台阶中间被踩得比两边低。越往上火把插得越密。',
  'loc:castle_tower_top': '风还是从四面来。田里的绿色很深。',
  'loc:cave_hall': '旧兵器里有些是断的，断口朝外。陶罐都倒着放。'
}
let touched = 0
for (const [id, text] of Object.entries(fixes)) {
  const place = byId.get(id)
  if (!place) throw new Error('找不到 ' + id)
  if (typeof place.desc === 'string') place.desc = { first: place.desc }
  place.desc.after = text
  touched++
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('削掉 ' + touched + ' 处"答案是……"的尾巴')
