import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
const set = (id, layer, text) => {
  const place = byId.get(id)
  if (typeof place.desc === 'string') place.desc = { first: place.desc }
  place.desc[layer] = text
}
// 我刚才把 "草被踩出一条" 改在了 first 上，可那句话本来在 after 里（同一格两层几乎一样，是老毛病）。
// 现在把 first 还原，改 after——两层不能是同一句的两种说法。
set('loc:west_field_fence', 'first', '篱笆少了一根，缺口正好一个人宽，草被踩出一条线。')
set('loc:west_field_fence', 'after', '篱笆的缺口比上个月宽了一点，新断的茬口还是白的。')
set('loc:south_field_s4', 'first', '那片绿草被踩出一条线，草倒下的方向朝北。')
set('loc:south_field_s4', 'after', '踩倒的草有横有竖——不像是同一个人走的。')
set('loc:square_north', 'after', '豆子筐少了一筐，地上留着一个圆印。')
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('三格的两层重新分开了')
