// 第二层：第二次来的时候看见的东西（desc.after）。村子那边 67 格都有了，城里和堡里还没有。
// 只写"这次才看见的那个细节"，不写时间流逝、不写谁在不在。
import { readFileSync, writeFileSync } from 'node:fs'

const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))

const after = {
  'loc:queen_chamber': '这次看见窗台上有一层薄灰，只在边上；中间被人擦过，擦的是一小块，不是整扇窗。',
  'loc:castle_outer': '再看的时候，石头缝里的灰扫得很齐，扫帚印一条一条平行——扫的人每天从同一个角开始。',
  'loc:castle_corridor': '地毯的花纹中间磨得浅，靠墙两边还是深的。这条走廊上走的人，都走正中间。',
  'loc:castle_kitchen_door': '门轴上的油是新抹的，多出来的一点蹭在门槛上，还没有黑。',
  'loc:castle_stables': '空着那一格的门框上有一道绳印，绳子拴过很多年。草料槽里剩下的是底下那层碎的——好的那层被拣走了。',
  'loc:castle_kitchen': '灶台边有一排钉痕，挂过东西，现在只剩钩子。锅盖上有一道补过的裂纹，焊得歪。',
  'loc:castle_chapel': '跪凳上有一道很深的凹，是膝盖常年在同一个位置压出来的。香炉里的灰是干的，底下还压着一层没烧尽的。',
  'loc:castle_tower_stairs': '台阶中间被踩得比两边低。越往上火把插得越密——修的人知道这一段最黑。',
  'loc:city_wall_west': '棚子底下晒的药草换过一茬，旧的那堆还堆在墙根，已经黑了。',
  'loc:city_gate_east': '守门人换了只手托着腮。枪靠在墙上，枪尖底下积了一小堆铁锈。',
  'loc:market_west': '布摊的绳子中间打过三个结，打法一模一样——这个摊子换过三回绳子，没换过手。',
  'loc:market_butcher': '磨刀石中间凹下去一条槽，很深。他磨刀的时候不看刀，看街。',
  'loc:market_east': '旧靴子摆成一排，鞋跟朝外。这些靴子是一只一只收来的，配不上对。',
  'loc:herb_market': '药味底下还有一层别的味道：灶灰、湿麻袋，还有一点血。门口那只碟子里落了一只苍蝇，没有人捻。',
  'loc:city_inn': '炉火边那块地砖被烤得发白。听的人还是多，说话的少；最里面那张桌子的人一直没换过姿势。',
  'loc:city_fountain': '池底的铜板有新有旧，新的发亮。喷出来的水打到池边上，那一圈却是干的。',
  'loc:cathedral_front': '台阶最上面一级的边角被坐塌了一块。门边的墙上贴过一张纸，只剩四个角。',
  'loc:cathedral': '彩窗最下面那块玻璃修过，颜色比旁边浅。跪着的人还是那个姿势，脚边的地上有一小摊水。',
  'loc:cathedral_lane': '窗台上的空碗换了个位置。窗子里的灯还亮着，照出来的是纸堆，不是人。',
  'loc:city_corner_se': '新划痕上落了一层灰。墙角堆着几块碎砖，是从来没有搬走的。',
  'loc:cooper': '空桶按大小排过，大的在里，小的在外。猫睡在另一只桶里。',
  'loc:lane_east': '车辙到头就没了，说明车是倒着推进巷子的。墙上有人用炭写过一个数，被雨冲掉一半。'
}

const touched = []
for (const [id, text] of Object.entries(after)) {
  const place = byId.get(id)
  if (!place) throw new Error(`找不到 ${id}`)
  const desc = typeof place.desc === 'string' ? { first: place.desc } : { ...(place.desc ?? {}) }
  desc.after = text
  place.desc = desc
  touched.push(id)
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(`补了 ${touched.length} 处 after`)
