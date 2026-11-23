import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const add = {
  'loc:village_road': ['路当中被踩出一道浅槽，槽里积着水，映着天。', '路边有一堆马蹄铁印，印子深的是载货的车。'],
  'loc:village_road_east': ['路东这一侧的石头上长着苔，只有背阴的一面有。', '有人把碎瓦片码成一摞，像是留着补墙用的。'],
  'loc:willow_grove': ['柳林里的地是湿的，走两步就能听见水声在脚底下。', '有几棵树被砍过，树桩上的新芽已经长到膝盖高。'],
  'loc:willow_west_edge': ['林子的西边豁开一道口子，风从这里进来，柳条都朝东倒。', '地上有一圈踩出来的空地，中间一堆冷了的灰。'],
  'loc:village_road_south': ['南头的路面比别处新，铺的石子是后补的。', '路边横着一根旧门梁，两头垫着石头，像是当凳子用。'],
  'loc:village_road_mid': ['东头这一段靠着墙，墙根下晒着几件洗过的衣服，没干。', '有只猫趴在墙头上，看见你，把尾巴收了起来。'],
  'loc:north_field_ridge': ['田埂上的草被割过，割口整齐，是最近才割的。', '埂中间有一处塌了，塌的地方垫着两只破筐。'],
  'loc:north_field': ['北野的土比南边干，风一起就是一层灰。', '地头立着一根木牌，字被雨泡掉了，只剩一个圈。'],
  'loc:north_field_river': ['靠河的这头地势低下去，水声盖住了别的声音。', '河边的石头上摊着几件渔具，绳头系在柳根上。'],
  'loc:west_field_north': ['西野的北头有一道车辙，往西去了，没有再回来。', '土是黄的，和南边的黑土不一样，抓一把就散。'],
  'loc:square_east': ['广场东头有一排拴过牲口的木桩，桩上的绳子早就解了。', '地上有一摊干了的草料，扫过又落回来。'],
  'loc:west_field': ['西野空着，风从这头刮到那头，中间没有东西挡。', '有几处地面被翻过，土块还是硬的，翻的人没接着翻。'],
  'loc:west_field_fence': ['篱笆少了好几根，剩下的朝一边歪。', '篱笆根下压着一块磨刀石，磨出一个月牙形的凹。'],
  'loc:forge_door': ['铁匠铺门口的地是黑的，踩上去有铁锈味。', '门边搁着一桶冷水，水面上浮着黑色的渣。'],
  'loc:square_west': ['广场西头的墙根下堆着一摞等着回炉的废铁，锈得发红。', '有人在这儿敲过东西，地上留着几片敲下来的铁皮。'],
  'loc:square': ['广场的石头地面被磨得发亮，中间那块最亮。', '角落里有一口钟架，钟不在，架子上留着绳子勒的印。'],
  'loc:east_lane_south': ['东街南段的屋檐低，走进去暗了一截。', '门边挂着一串风干的辣椒，颜色已经发黑。'],
  'loc:west_field_end': ['西野到头是一道石头垒的矮墙，石头没垒齐，中间漏风。', '墙外面还是荒地，没有路，只有草被压过的痕迹。'],
  'loc:west_field_corner': ['南角有一口废了的井，井口拿木板盖着，压了石头。', '木板缝里透出凉气。'],
  'loc:riverbank': ['河滩上的石头被水磨得圆，大的能坐下一个人。', '有几根被水冲下来的木头横在滩上，一头埋在沙里。'],
  'loc:riverbank_down': ['下游的水面宽，流得慢，水声也低。', '岸边的泥上有一串脚印，往上走就没了。'],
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
