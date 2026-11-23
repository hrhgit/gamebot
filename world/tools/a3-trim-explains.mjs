import { readFileSync, writeFileSync } from 'node:fs'
const placesPath = 'content/places.json'
const places = JSON.parse(readFileSync(placesPath, 'utf8'))
const byId = new Map(places.places.map(place => [place.id, place]))
const fixPlace = (id, layer, text) => {
  const place = byId.get(id)
  if (!place) throw new Error('找不到 ' + id)
  if (typeof place.desc === 'string') place.desc = { first: place.desc }
  place.desc[layer] = text
}
// intro 不是 desc，单独改
places.intro = places.intro.replace(
  '杆子上有一圈绳子勒出来的亮痕，说明旗子挂了很多年，是最近才摘掉的。',
  '杆子上有一圈绳子勒出来的亮痕，勒得很深。旗不在了。'
)
fixPlace('loc:swamp_wreck', 'first', '半条船陷在泥里，只露出船头和一根断桅。船板是新的，钉子还没锈。船舱里有水声。')
fixPlace('loc:lane_east', 'first', '巷子通到东门背后。地上有车辙，辙印很浅。')
fixPlace('loc:lane_east', 'after', '车辙到头就没了，没有拐出去。墙上有人用炭写过一个数，被雨冲掉一半。')
fixPlace('loc:west_road', 'first', '一条往西去的土路。路两边的草长得很高。')
fixPlace('loc:queen_chamber_door', 'after', '还是这扇门。铜把手上有新的指纹，很浅。')
fixPlace('loc:castle_tower_stairs', 'first', '一圈一圈往上的石阶，越往上越窄。墙上插着火把，火苗一动不动。往上的头两级台阶上有一道新扫出来的痕，扫的方向一致。')
fixPlace('loc:cave_mouth', 'night', '洞口比外面黑，黑得很齐，像有人把黑砌在门框里。里面传出来一点回声，回来得慢。')
writeFileSync(placesPath, JSON.stringify(places, null, 2) + '\n', 'utf8')

const itemsPath = 'content/items.json'
const items = JSON.parse(readFileSync(itemsPath, 'utf8'))
const itemById = new Map(items.items.map(item => [item.id, item]))
const ingot = itemById.get('item:iron_ingot')
if (!ingot) throw new Error('找不到铁锭')
ingot.desc = '压手的铁块，切口还是亮的。是从断了货的商路上漏出来的。'
const altar = itemById.get('item:chapel_altar_candles') ?? items.items.find(item => item.text && item.text.includes('点蜡的人换过一边站'))
if (altar) altar.text = '台面正中那一圈最旧，边缘被手磨得发亮；旁边几个新印子偏了。脚边落着一根掐断的烛芯。'
writeFileSync(itemsPath, JSON.stringify(items, null, 2) + '\n', 'utf8')
console.log('削掉 10 处"说明……"的推断')
