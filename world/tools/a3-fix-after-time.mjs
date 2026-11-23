import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
const set = (id, layer, text) => {
  const place = byId.get(id)
  if (typeof place.desc === 'string') place.desc = { first: place.desc }
  place.desc[layer] = text
}
// 三条 after 都写了"时间经过"或"你上次做过什么"——玩家两分钟前刚走又回来时，它们就不真了。
set('loc:village_road_fork', 'after', '路口还是那样。旗杆立着，杆上没有旗。杆根那一圈的土被踩得很实。')
set('loc:square', 'after', '广场上有一摊没扫的谷壳，风把谷壳吹成一条线，一直通到东头。')
set('loc:cave_deep', 'after', '石板还靠在那儿。石板面上有一处被摸得发亮，别处蒙着薄薄一层土。')
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('三条 after 改成"任何时候都成立"')
