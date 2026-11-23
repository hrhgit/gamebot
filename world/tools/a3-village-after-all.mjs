import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const after = {
  'loc:willow_north_tip': '断口那几根柳条被风推到一边，露出底下一小块更暗的土。',
  'loc:willow_deep': '柳枝拨开的那条缝合上了一点，风一过又开。',
  'loc:village_road_north': '北口那面墙上多了一张告示，压在最上面，边角还没服帖。',
  'loc:village_road_east': '那摞碎瓦少了两块，地上留着一个码过的方印。',
  'loc:willow_grove': '水声比刚才清楚了些，脚下的地更软。',
  'loc:willow_west_edge': '那堆冷灰被风翻了一下，底下还是黑的。',
  'loc:village_road_south': '那根门梁被人挪了半尺，垫的石头也换了。',
  'loc:village_road_mid': '晾着的衣服收走了一件，绳上还剩一只空夹子。',
  'loc:north_field_ridge': '塌下去的那处被填了两筐土，垫的筐不见了。',
  'loc:north_field': '地头那根木牌被扶正了，土还是新压的。',
  'loc:north_field_river': '渔具收走了，柳根上还剩一圈水印。',
  'loc:west_field_north': '那道往西的车辙里多了一段新印，只压到半路。',
  'loc:west_field_wheat': '麦子被风压出几道弯，弯的方向都朝南。',
  'loc:forge_hearth': '风箱上多了一只手印，是按着借力留下的。',
  'loc:square_north': '豆子筐上盖了一块布，布角被风掀起一角。',
  'loc:square_well': '井绳被放下去了一截，绳头上还留着攥过的痕。',
  'loc:east_lane': '街上多了一摊水，是刚泼的，边上还有湿的鞋印。',
  'loc:wharf': '埠头的船绳被重新系过，结法和刚才不一样。',
  'loc:west_field': '那几处翻过的土被雨淋平了一点，土块散了。',
  'loc:square_west': '废铁堆被人翻过，翻出来的搁在旁边，没归回去。',
  'loc:square_center': '那圈麦壳被扫开了一半，扫帚印很清楚。',
  'loc:square_south': '南头多了一张空凳子，凳面上有刚坐过的温印。',
  'loc:east_lane_south': '屋檐下那串辣椒少了两只，地上留着籽。',
  'loc:wharf_jetty': '栈桥上多了一摊水，是从桥板缝里渗出来的。',
  'loc:west_field_end': '矮墙的缺口被塞了两抱草，草还新鲜。',
  'loc:west_field_corner': '盖井的木板被挪开一条缝，压着的石头还在。',
  'loc:south_lane_north': '门口那双刷干净的鞋不见了，地上留着两个鞋底印。',
  'loc:south_lane_upper': '门槛上那只碗被收进去了，门关上了。',
  'loc:chapel': '门口石阶上多了一层灰，是刚扫过的。',
  'loc:south_lane_east': '刷墙的白灰桶被扶正了，桶沿挂着刷子上的白灰。',
  'loc:inn_back': '桌上那只空碗被拿走了，桌面留着一圈水渍。',
  'loc:south_field_west': '埂上塌的那一角被人用脚踩平了。',
  'loc:south_lane_west_end': '水缸里有了半缸水，缸沿是湿的。',
  'loc:south_lane_w1': '钉死的门上多了一道新划痕，是撬过的。',
  'loc:south_lane_w2': '药味淡了一点，窗上那张纸被揭开一个角。',
  'loc:south_lane_s': '那家门上的新锁换成了旧的，锁孔上有油。',
  'loc:south_lane_e1': '炭圈被重新描过，线更黑。',
  'loc:south_lane_east_end': '那辆独轮车被扶起来了，靠着墙。',
  'loc:fisher_hut': '门口多了一摊水，是从网里滴下来的。',
  'loc:south_field_n1': '犁沟被雨打平了一段，垄形还在。',
  'loc:south_field_n2': '沟里的水浅了，露出沟底的陶片。',
  'loc:south_field_paddy': '那片没割的稻子少了一小片，割口是新的。',
  'loc:south_field_n3': '那顶草帽被正过来了，帽檐朝上。',
  'loc:south_field_n4': '坡上那个窝被坐得更大了些。',
  'loc:south_field_n6': '碎陶被扫成一小堆，堆得比刚才整齐。',
  'loc:south_field_river': '田埂上那串脚印又被踩了一遍，印子叠着。',
  'loc:south_field_far': '墙根下的稻草少了一半，剩下的摊开了。',
  'loc:south_field_s1': '竹竿上的布条换了一条，颜色不一样。',
  'loc:south_field_s2': '车辙里那段绳头被人抽走了，土上留着一个洞。',
  'loc:south_field_s3': '断桩旁边多了一小堆木屑，是刚削的。',
  'loc:south_field_gate': '路口那根歪树枝被扶直了，底下的土也是新的。',
  'loc:south_field_s4': '那片绿草被踩出一条线，草倒下的方向朝北。',
  'loc:south_field_s5': '草叶上多了一层水，风一过响得更低。',
  'loc:south_field_s6': '沙地上的爪印被抹平了，只剩一个。',
  'loc:riverbank_down': '水线退了一指，滩上多出一条湿的边。',
}
let n = 0
for (const place of data.places) {
  const text = after[place.id]
  if (!text) continue
  if (typeof place.desc === 'string') place.desc = { first: place.desc, after: text }
  else place.desc = { ...place.desc, after: text }
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`给 ${n} 个格子加了"第二次进来"`)
