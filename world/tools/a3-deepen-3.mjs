import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const add = {
  'loc:road_1': ['路面上的车辙有两条，一条深一条浅。深的那条压的是重车。', '路边隔一段就有一块垫脚石，摆得很齐。'],
  'loc:road_west_grass': ['草长到腰高，人一进去就看不见脚。草里有一条踩出来的窄道。', '草籽粘在裤脚上，走一步掉一点。'],
  'loc:road_ruts': ['旧车辙里长出了草，车早就不走这条了。', '辙边有一块被压碎的瓦，碎口很老了。'],
  'loc:road_dry_willow': ['枯柳的树皮剥了一半，露出来的木头是白的。', '树洞里塞着一团布，还没烂。'],
  'loc:road_river_rocks': ['石头大小不一，大的到膝盖。有人在上面踩过，落脚的地方是干的。', '石缝里卡着一只破草鞋。'],
  'loc:pinewood_1': ['松针铺了一指厚，踩下去没声音。', '树身上有一道道旧刀痕，齐胸高。'],
  'loc:pinewood_fallen': ['倒下的树横在路当中，树皮上长着白的菌。', '树干底下压出一片没有草的地。'],
  'loc:pinewood_old': ['这棵树要两个人合抱，树根把地拱起来一块。', '树皮上刻着几个字，被树长大的力拉得变了形。'],
  'loc:pinewood_2': ['东边的林子稀一些，能看见天。', '地上有被拔过的草，拔的痕迹是新的。'],
  'loc:pinewood_deep': ['越往里越静，风到不了这儿。', '脚底下有树枝断的声音，断的不是你踩的那一根。'],
  'loc:pinewood_dead': ['枯枝密得挡路，得用手拨开。', '有一处被压断的枝条是新断的，断口发白。'],
  'loc:pinewood_trail': ['兽径只容一个人走，两边都是软落叶。', '径上有一处草被踩实了，印子是扁的。'],
  'loc:pinewood_thicket': ['荆条上有倒刺，挂着几缕旧布。', '丛里有一小块空地，草被压平了。'],
  'loc:barrow_foot': ['坡脚堆着碎瓦和碎陶，是从上面塌下来的。', '有半截墙还立着，墙上有烟熏的黑。'],
  'loc:barrow_slope': ['半坡上的草贴着地长，风一过整片倒。', '坡上有一道被水冲出来的沟，沟里是石头的白。'],
  'loc:barrow_trench': ['壕沟一人多深，沟底是干的。', '沟壁上有几处挖过的浅坑，像有人翻找过。'],
  'loc:bridge_span_n': ['北段的桥板是新的，压上去还有木头的响。', '桥栏上刻着一道一道的记号，刻到一半停了。'],
  'loc:bridge_span_s': ['南半段的桥板旧，中间那块颜色更深。', '桥板缝里往下看，水在下面走。'],
  'loc:bridge_rail': ['桥栏被摸得发亮，扶手那一段最亮。', '栏上系过绳子，留下几道勒痕。'],
  'loc:bridge_shallows': ['水只到脚踝，底下的石头滑。', '滩上有几块石头被翻动过，下面露着沙。'],
}
let n = 0
for (const place of data.places) {
  const lines = add[place.id]
  if (!lines) continue
  place.wait = [...(place.wait ?? []), ...lines]
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`给 ${n} 个格子加了内容`)
