import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
const after = {
  'loc:south_track_north': '指路的树枝有几根换过位置，断口还是白的——新的。',
  'loc:swamp_edge': '水草被踩出一条道，断掉的草叶还是新的：有人从这里进去过。',
  'loc:swamp_mire': '泥上那层彩虹膜被搅开过，边缘还凝着。青蛙不在原来那块泥上了。',
  'loc:swamp_reeds': '枯苇里那条压出来的道，多了一道更深的印子——拖什么东西走过的。',
  'loc:witch_hut': '门梁上的铜片被擦得发亮，骨头没有。门口的烟是直着上去的。',
  'loc:swamp_float': '草皮上那圈压痕大了一点，边缘的草没有断——不是坐出来的，有东西在这儿卧过。',
  'loc:swamp_wreck': '这次看清了：断桅上系过绳，绳还在，另一头垂进水里。船板缝里嵌着一点干了的油。',
  'loc:swamp_deep': '软泥上有一串很浅的脚印，到水边就没了，没有回来的。',
  'loc:swamp_dead_tree': '树根下被坐过的那块地又平了一点。树杈上那只鞋还系在原来的枝上，鞋带没有动过。',
  'loc:pinewood_mouth': '林口那些被咬断的木头，断口都朝外——那东西是从里面出来的。',
  'loc:pinewood_1': '松针上有踩过的痕，很浅，从北边过来，又往北去了。',
  'loc:pinewood_fallen': '倒木被抓掉的那块树皮露出了白木，颜色还没变深——抓得很新。',
  'loc:pinewood_old': '树根下那个洞里，草是被压断的，不是踩倒的。',
  'loc:pinewood_clearing': '地上那些圈被踩得更实了。中间那摊干掉的血里夹着几根毛。',
  'loc:pinewood_2': '这几道抓痕比旁边的旧痕深，底下渗出的松脂还没干透。',
  'loc:pinewood_deep': '那个能看见天的亮口子，比人窄——是树倒了以后留下的缝。',
  'loc:pinewood_dead': '地上的茬子有一片被压平了。断枝底下压着几根鸟骨。',
  'loc:pinewood_trail': '路边的骨头被啃干净了，只有一根留着咬痕。窄路上有一串很小的蹄印。',
  'loc:pinewood_thicket': '荆上的布条不止一条，有几条旧得发白。最上面那条撕口整齐，是新的。',
  'loc:pinewood_camp': '杆子上被绳子勒出的印有深有浅，换过好几次——挂的东西一次比一次重。',
  'loc:road_south_end': '倒着的指路牌被人扶起来过，又倒了。牌子底下的土是松的。',
  'loc:road_1': '塌了用碎石填过那一段，石缝里长出了草——填了不止一季。',
  'loc:road_fork': '路口那堆狼粪被人踩开了，留下的是人的脚印。往东的小路口多了一根折断的树枝。',
  'loc:road_west_grass': '荒草里那半截轮子被挪过，草被压出一条道，通往路边。',
  'loc:road_ruts': '旧车辙里积着水，映着天。辙印边上长出了新草，只有中间没有。',
  'loc:road_2': '风口的草被吹断了几根，断口朝南——风是从北边来的。',
  'loc:road_north': '这一段路面比别处高。地上有一道干了的泥印，从桥那边拖过来的。',
  'loc:road_west_pit': '坑底那根矛杆被拔出来过，又插回去，方向转了半圈。',
  'loc:road_dry_willow': '枯柳里塞的干草被掏空了一半，剩下的压得很紧——有人在这儿藏过东西。',
  'loc:road_north_end': '桥头的骨头被踢到了一边。桥栏上蹭掉一片石皮，是新的。',
  'loc:road_river_rocks': '石头上滑溜溜的那层被刮掉过一片，是脚印，光着脚。',
  'loc:road_river_willows': '柳丛底下那个窝里的干草被翻过，窝底有一小撮不是草的毛。'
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
