import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
// 往静湖这条路上，给几处空路加“有人走过/有东西动过”的痕迹——玩家跟着痕迹走，不跟着箭头走。
const add = {
  'loc:track_fork_lake': ['岔路口有一串脚印往湖边去，步子很小，不像是赶路的。', '路边草茎上有水珠被蹭掉的一条线，一直通到湖边。'],
  'loc:lake_north_shore': ['岸边的碎石里插着几根削尖的树枝，像是有人在这儿试过什么。', '水边有一小片被踩实的泥，尺寸比鞋小。'],
  'loc:lake_birch': ['桦树皮上有新旧两层刻痕，旧的高，新的低——刻的时候人矮了。', '树干底下堆着一小把干树枝，摆得很齐，像留着下次用。'],
  'loc:willow_deep': ['柳枝被拨开过一条缝，缝还没合回去。', '地上有一处被压平的草，形状是坐出来的。'],
}
let n = 0
for (const place of data.places) {
  const lines = add[place.id]
  if (!lines) continue
  place.wait = [...(place.wait ?? []), ...lines]
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`加了 ${n} 处`)
