import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const after = {
  'loc:square': '广场上多了一摊没扫的谷壳，风把谷壳吹成一条线，一直通到东头。',
  'loc:village_road': '路当中那道水槽干了一半，剩下的一半映着天，比刚才亮。',
  'loc:south_lane_mid': '墙根那堆纸灰被风扫开了一点，底下露出半块没烧的纸，边上还看得见字。',
  'loc:south_field_n5': '草垛的洞被人拿草堵回去了一半，堵得不严，漏着黑。',
  'loc:riverbank': '河滩上的木头被水推得挪了位置，底下压出一个湿的印子。',
  'loc:square_east': '拴牲口的木桩之间多了一条绳子，松松地垂着，两头都没系。',
  'loc:forge_door': '门口的水桶被人拎走了，地上留着一个干的圆圈。',
  'loc:west_field_fence': '篱笆少了一根，缺口正好一个人宽，草被踩出一条线。',
}
let n = 0
for (const place of data.places) {
  const text = after[place.id]
  if (!text) continue
  if (typeof place.desc === 'string') place.desc = { first: place.desc, after: text }
  else place.desc = { ...place.desc, after: text }
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`给 ${n} 个格子加了"第二次进来"`)
