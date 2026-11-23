import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const add = {
  'loc:south_field_gate': ['路口插着一根歪树枝，像是标记。', '往里的路窄，草长到路中间。'],
  'loc:south_track_north': ['小路两边是矮灌木，走出去就是沼泽。', '路面软，踩下去有水渗出来。'],
  'loc:swamp_reeds': ['芦苇是枯的，风一过整片响。', '苇丛里有一条被压出来的道，通向更深处。'],
  'loc:swamp_float': ['这块地会晃，草根缠在一起托着。', '岛边有气泡冒上来，破了才响。'],
  'loc:swamp_deep': ['水到膝盖，泥底下是软的。', '有东西在水里动了一下，没有露出来。'],
  'loc:east_bank_reeds': ['芦苇比人高，里面有一条被压出来的道。', '苇叶上有水，蹭到袖子就湿一片。'],
  'loc:east_bank_track': ['沿河的小径是硬土，车辙以外全是草。', '路边有一根界石，半埋着。'],
  'loc:riverside_track_s': ['这一段河面宽，风贴着水走。', '岸边的草里有东西动了一下，没有再动。'],
  'loc:east_bank_south': ['小径在这里并进一条更宽的路，路上有碎瓦。', '碎瓦是从城里吹出来的，边还是白的。'],
  'loc:lake_east_shore': ['东岸的石头碎，走上去响。', '水边的泥上有鸟的爪印。'],
  'loc:lake_shallows': ['浅湾的水底看得见，石头是绿的。', '水下有细小的东西在动，一碰就散。'],
  'loc:city_wall_west': ['城墙的砖缝里长着草，越往上越少。', '墙根有一道干了的雨水痕。'],
  'loc:cathedral_front': ['门前的石阶被跪得发亮，中间那级最亮。', '台阶缝里积着蜡，一滴一滴叠起来。'],
  'loc:cathedral_lane': ['后巷窄，两边的墙贴近。', '巷子里有香灰味，混着厨房的油味。'],
  'loc:city_corner_se': ['角楼底下有一段台阶，通向墙上。', '墙上有个射击孔，孔边被摸得发亮。'],
  'loc:lane_east': ['巷口的门洞矮，走过去要低头。', '墙上钉着一块木牌，字被刮掉了。'],
  'loc:west_gate': ['城门开着一半，风过门轴就响。', '门里坐着两个人，看着外面。'],
  'loc:west_road': ['驿道往西，路面上的石子被车压进土里。', '路边的里程碑被撞歪了。'],
  'loc:castle_corridor': ['长廊两侧的门都关着，只有尽头那扇开着一条缝。', '地上有一条被脚步磨亮的中线。'],
  'loc:castle_chapel': ['几排座位，前面一张石台。', '座位上有新跪过的印子，草垫还温着。'],
  'loc:castle_tower_stairs': ['石阶一圈一圈往上，越往上越窄。', '扶手上系着一段旧绳，打了个死结。'],
  'loc:cave_mouth': ['洞口半掩着，土是湿的。', '里面有一股土腥味，比外面凉。'],
  'loc:cave_pool': ['水洼很浅，水面上浮着一层膜。', '洼边有一串脚印，到水边就没了。'],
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
