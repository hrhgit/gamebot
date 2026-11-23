// 补最后一次夜景（11 格，含沼泽深处），并把沉船的夜景与那盏灯改得不和状态打架。
// 只动这几条字符串；文件其余部分原样写回。
import { readFileSync, writeFileSync } from 'node:fs'

const placesPath = 'content/places.json'
const file = JSON.parse(readFileSync(placesPath, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))

const nights = {
  'loc:city_corner_se': '角楼的窗洞朝着城外的黑。风从砖缝里钻进来，吹得砖地上那支断弩箭挪了半寸，箭头碰砖，响了一下。',
  'loc:swamp_float': '浮岛比白天小了半圈——水涨上来了。苇丛里有很细的响声，像很远的地方有人在吹气。',
  'loc:city_wall_west': '墙上的砖缝里长着草，夜里看不见墙顶。往西全是黑的田，连一条线都没有。',
  'loc:cathedral_front': '门廊底下的黑比外面更实。门上的铜环夜里是凉的，摸上去像碰到了另一只手。',
  'loc:cave_mouth': '洞口比外面黑，黑得很齐，像有人把黑砌在门框里。里面传出来一点回声，说明这洞不浅。',
  'loc:cave_pool': '水洼只反映一小片黑。走近了，水面才亮一点——是洞顶哪道缝漏下来的一线天。',
  'loc:lane_east': '巷子里只有两头的黑。窗纸后面没有灯，有人在里面翻了个身，床板响了一声。',
  'loc:caravan_old_camp': '旧营的火塘是冷的，灰里能摸出一块没烧透的木炭。风把帐篷的绳子一下一下打在木桩上。',
  'loc:swamp_edge': '边缘的草是干的，再往里就湿了。夜里分不清哪块地能踩——只有水面反着一点天光的地方是薄的。',
  'loc:swamp_reeds': '枯苇在夜里是白的，一片一片，像站着不少人。风停了它们也停，比风慢半拍。',
  'loc:swamp_deep': '深处没有地面，只有一层浮草盖着水。脚下的动静传得很远，然后那边有什么东西应了一声，很轻。'
}

// 沉船：夜景不点灯（油光留着），灯亮不亮交给规则说。
nights['loc:swamp_wreck'] = '沉船在夜里像一段倒下的树。水面上浮着一层薄薄的油光，绕着船身打转，不散。'

const missing = []
for (const [id, night] of Object.entries(nights)) {
  const place = byId.get(id)
  if (!place) { missing.push(id); continue }
  place.desc = { ...(place.desc ?? {}), night }
}
if (missing.length) throw new Error(`找不到这些地方：${missing.join(', ')}`)
writeFileSync(placesPath, JSON.stringify(file, null, 2) + '\n', 'utf8')

// 那盏灯：物件描写不随状态变（亮不亮、灭没灭由规则说）
const itemsPath = 'content/items.json'
const items = JSON.parse(readFileSync(itemsPath, 'utf8'))
const lantern = items.items.find(item => item.id === 'item:wreck_lantern')
if (!lantern) throw new Error('找不到那盏灯')
lantern.desc = '一盏铜皮提灯，挂在沉船的舱口。灯罩被烟熏黄了一圈，玻璃上有一道裂纹，用蜡封过。'
lantern.text = '灯罩上有手印，印子很小，像有人两只手捧着它挪过位置。油罐搁在灯底下接漏，罐底积了一层，没有人倒过。'
writeFileSync(itemsPath, JSON.stringify(items, null, 2) + '\n', 'utf8')

// 开局那盏灯是点着的：不种这一条，菜单里会出现「点着」——一盏正亮着的灯还能被点着。
const buildPath = 'content/build.mjs'
const raw = readFileSync(buildPath, 'utf8')
if (!raw.includes("'lit(item:wreck_lantern)'")) {
  const anchor = "  'blocking(char:grey_wolf)',\n"
  if (!raw.includes(anchor)) throw new Error('build.mjs 的初始事实锚点找不到')
  writeFileSync(buildPath, raw.replace(anchor, anchor + "  'lit(item:wreck_lantern)',\n"), 'utf8')
}

console.log(`改了 ${Object.keys(nights).length} 处夜景、1 盏灯、1 条初始事实`)
