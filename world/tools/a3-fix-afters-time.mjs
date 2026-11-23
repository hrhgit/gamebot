import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
// 这几条 after 里带了"隔了一段时间才成立"的比较，两分钟前刚走又回来说不通。改成只说这一格现在有什么。
const fixes = {
  'loc:city_wall_west': '棚子底下晒的药草底下还压着一层旧的，已经黑了。晒药的绳子松了一道。',
  'loc:city_inn': '炉火边那块地砖被烤得发白。最里面那张桌子的人背对着门坐，椅子只有两条腿着地。',
  'loc:pinewood_clearing': '圈上的草被踩平下去，断口是新的。中间那摊干掉的血里夹着几根毛。',
  'loc:swamp_float': '草皮上那圈压痕边缘的草没有断——不是坐出来的，有东西在这儿卧过。',
  'loc:swamp_reeds': '枯苇里那条压出来的道上有一道更深的印子，比别处宽——拖什么东西走过的。',
  'loc:road_fork': '路口那堆狼粪被人踩开了，留下的是人的脚印。往东的小路口上，一根树枝从中间折断，断口朝外。',
  'loc:lake_keeper_hut': '屋里铺的草压出来的那个印子还是同一个位置，只是更深。门后头钉着一根绳子。'
}
for (const [id, text] of Object.entries(fixes)) {
  const place = byId.get(id)
  if (!place) throw new Error('找不到 ' + id)
  if (typeof place.desc === 'string') place.desc = { first: place.desc }
  place.desc.after = text
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('改了 ' + Object.keys(fixes).length + ' 处')
