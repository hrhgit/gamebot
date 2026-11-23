// 给几个最常站人的格子补等待句（原来站一会儿只有一句「你站了一会儿」）。
// 只写"这一格"，不写在那一格里的人；不写会随玩家动作变的东西（灯亮没亮、车在不在）。
import { readFileSync, writeFileSync } from 'node:fs'

const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))

const waits = {
  'loc:village_road_north': [
    '北口的风从官道那边过来，带着一点河味。',
    '界石上那张告示的边角被风掀起一角，又贴回去。'
  ],
  'loc:wharf_jetty': [
    '桩上的绳套磨得发亮，有一处是新的。',
    '水拍在桩子上，一下，一下，间隔很匀。'
  ],
  'loc:market_east': [
    '地上有一层烂菜叶，被踩得贴在石板上。',
    '收摊的绳子绕在柱子上，绕得很整齐，人已经走了。'
  ],
  'loc:city_gate_south': [
    '门洞里穿堂风很硬，吹得墙上的告示哗哗响。',
    '门槛被车辙磨出一道槽，槽里积着水。'
  ],
  'loc:swamp_wreck': [
    '舱口下面有梯子，最下面两格泡在水里。',
    '船身外侧有一道新刮痕，从水线一直划到船底。'
  ],
  'loc:swamp_dead_tree': [
    '树皮掉了大半，剩下的挂在树上，风一吹就响。',
    '树根底下有一圈被坐出来的浅坑，草没有再长回去。'
  ],
  'loc:lake_keeper_hut': [
    '屋檐下面挂着一串晒干的草，闻着是苦的。',
    '门口的泥地上有两道拖痕，一进一出，都不是新的。'
  ],
  'loc:pinewood_camp': [
    '火堆里的灰是白的，压在底下的那一层还是黑的。',
    '树上钉着一块木板，上面刻的记号被摸得发亮。'
  ]
}

const missing = []
let added = 0
for (const [id, lines] of Object.entries(waits)) {
  const place = byId.get(id)
  if (!place) { missing.push(id); continue }
  const existing = Array.isArray(place.wait) ? place.wait : []
  const fresh = lines.filter(line => !existing.includes(line))
  if (!fresh.length) continue
  place.wait = [...existing, ...fresh]
  added += fresh.length
}
if (missing.length) throw new Error(`找不到这些地方：${missing.join(', ')}`)
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(`补了 ${added} 条等待句，涉及 ${Object.keys(waits).length} 格`)
