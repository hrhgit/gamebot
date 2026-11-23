import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
const edits = [
  ['loc:west_field_fence', 'first', '篱笆少了一根，缺口正好一个人宽。缺口前后的草都往里倒。'],
  ['loc:south_field_s4', 'first', '那片绿草压着一条印子，倒的方向朝北。'],
  ['loc:barrow_slope', 'after', '贴地的草让出一条上坡的道，草茎都折向同一边。'],
  ['loc:south_field_s4', 'night', '那片比别处绿的草，夜里只剩脚底下的软。'],
  ['loc:pinewood_2', 'night', '树皮上那几道抓痕，夜里得靠手滑过去才知道有多宽。'],
  ['loc:swamp_dead_tree', 'night', '枯树在夜里只是一根竖着的黑。树底下有踩出来的路，走到这里就没了——泥是软的，脚印存不住。'],
  ['loc:lake_steps', 'night', '水下的石阶在夜里是一道深的黑，一级压着一级往下。刻字的地方反光，像有人用湿手在上面抹过。'],
  ['loc:square_north', 'wait:0', '豆子筐上盖着一块布，风一吹，布边翻过来。'],
  ['loc:bridge_rail', 'first', '靠在栏杆上往下看，水面上浮着一层灰白的东西，颜色不对。']
]
const isWait = layer => layer.startsWith('wait:')
for (const [id, layer, text] of edits) {
  const place = byId.get(id)
  if (!place) throw new Error('找不到 ' + id)
  if (isWait(layer)) {
    const index = Number(layer.split(':')[1])
    if (!Array.isArray(place.wait) || !place.wait[index]) throw new Error(id + ' 没有第 ' + index + ' 条等待句')
    place.wait[index] = text
  } else {
    if (typeof place.desc === 'string') place.desc = { first: place.desc }
    place.desc[layer] = text
  }
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('改了 ' + edits.length + ' 处重复句式')
