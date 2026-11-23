import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
const after = {
  'loc:lake_north_shore': '岸边草叶上有一道压过的痕，从北边过来，到水边就断了。草没有断，只是弯着。',
  'loc:lake_island': '围成一圈的石头，每一块都朝里歪。圈里的地比外面低，踩上去是实的。',
  'loc:lake_birch': '刻过的名字里，有些被刀削平了，削的痕比刻的浅。最上面那个名字是新刻的。',
  'loc:lake_altar': '那两个浅窝里都积着水，水是一样深的。石头有一侧被磨得更光——跪的人都在同一边。',
  'loc:lake_keeper_hut': '屋里铺的草被换过一层，压出来的那个印子还是同一个位置。门后头钉着一根绳子。',
  'loc:lake_east_shore': '草长到水里不烂，是因为水底有石头压着根。岸边有一处草被踩倒了，通往水里。',
  'loc:lake_steps': '石阶每一级的边角都被磨圆了。最上面第三级的侧面刻着字，要在水里才看得见。',
  'loc:lake_shallows': '沙上那张白，是有东西滤出来的。湾边有一块石头，底下压着一小截布。',
  'loc:barrow_foot': '碎石上的刻痕是名字，一行一行。有几个刻得比别的深，像是刻的人手在抖。',
  'loc:barrow_slope': '贴地的草被踩出一条上坡的道，草茎都折向同一边——人是从同一个方向上去的。',
  'loc:barrow_top': '被人摆正的那块石头底下垫了碎石，垫得很稳。石头顶上是平的，被坐过。',
  'loc:barrow_trench': '沟底那些生锈的东西是矛头和扣子，排得不整齐——是收拢过的，不是扔下的。',
  'loc:barrow_stone': '石碑断口很平，不是风磨的，是凿断的。碑座下面还有半行字，被土盖着。',
  'loc:barrow_below': '洞口边的新土是从里面翻出来的，土里夹着碎的陶片。往黑里听，有回声。',
  'loc:barrow_steps': '石阶被踩得中间低两边高。草是红的，因为底下是烧过的土。',
  'loc:bridge_north': '北岸桥头的砖被撬走了一层，撬痕很新。雾里有灯，但灯不动。',
  'loc:bridge_span_n': '栏杆断口露出的石头是白的，还没被雨染深——断得不久。缝里的草被踩倒了几根。',
  'loc:bridge_span_s': '桥面上的拖痕到头的地方有一小撮碎草，是拖的东西上掉下来的。',
  'loc:bridge_south': '石柱上系过的绳子是新的，断口参差，是被拉断的。柱子底下有一圈磨痕，比绳子低。',
  'loc:bridge_rail': '水面上那层油一样的东西顺着水往南走，不走别处。栏杆内侧有一道手印，是干的。',
  'loc:bridge_shallows': '那串大脚印的脚趾朝前，没有回来的印子。浅滩的水比看上去浅，底下是硬的。',
  'loc:east_bank_wharf': '旧渡船的绳子被人解开过又系上，结换了一种打法。埠头的木板上多了一处被坐过的亮。',
  'loc:east_bank_reeds': '苇子那条压出来的道上，有一处被压得更低——有人在这儿蹲过。',
  'loc:east_bank_track': '路中间的车辙是空车压的，两边深浅一样。路边有一块石头被搬开过，底下的土是干的。',
  'loc:riverside_track': '靠着水那一边的土被水掏空了一截，路面剩下半幅。路中间有一行脚印，只有去的。',
  'loc:track_fork_lake': '往东那条小路上的草倒的方向不对——是从里面往外倒的，而且只有最近这一段。',
  'loc:riverside_track_s': '这一段小径上散着几片碎瓦，瓦上还有没冲掉的灰。对岸的细线里有一点灯。',
  'loc:east_bank_south': '碎瓦里混着几块烧过的木炭，是最近才被扫出来的。路面被车轮压出新辙。',
  'loc:west_gate': '门板上那块被磨平的牌子，底下还留着一个刻得很深的字，被后来的漆盖过。',
  'loc:west_road': '路两边的高草中间，有一条被踩倒的窄道，是人走出来的，不是车。',
  'loc:cave_mouth': '洞口内壁有一层薄薄的黑，是火把举着进去时熏的。地上有一串脚印，进去的比出来的多。',
  'loc:cave_hall': '旧兵器里有些是断的，断口朝外——打的时候就断在里面了。陶罐都倒着放。',
  'loc:cave_pool': '水洼边上一圈是干的。水里映不出人，但能映出洞顶那道缝，缝里有天。'
}
const touched = []
for (const [id, text] of Object.entries(after)) {
  const place = byId.get(id)
  if (!place) { console.log('跳过（没有这一格）：' + id); continue }
  const desc = typeof place.desc === 'string' ? { first: place.desc } : { ...(place.desc ?? {}) }
  desc.after = text
  place.desc = desc
  touched.push(id)
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(`补了 ${touched.length} 处 after`)
