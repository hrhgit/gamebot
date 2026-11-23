import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/items.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const known = new Set(data.items.map(item => item.id))
const newItems = [
  { id: 'item:scrap_iron', name: '一截断掉的铁条', traits: ['portable', 'metal'], at: 'loc:square_west',
    desc: '从废铁堆里露出来的一截铁条，断口是砸断的，不是锯的。',
    text: '铁还算好，没有锈透。砸断它的人大概是想留一截能用的。' },
  { id: 'item:whetstone', name: '一块磨刀石', traits: ['portable'], at: 'loc:west_field_fence',
    desc: '篱笆根下压着的一块磨刀石，中间磨出一个月牙形的凹。',
    text: '凹处是湿的。有人刚在这儿磨过东西，磨下来的铁屑还粘在边上。' },
  { id: 'item:driftwood', name: '一根冲下来的木头', traits: ['portable'], at: 'loc:riverbank',
    desc: '河滩上横着的一根木头，一头埋在沙里，另一头磨得发白。',
    text: '木头上有斧子砍过的印子，砍到一半停了——木心里有一道裂。' },
  { id: 'item:pot_shard', name: '一片带釉的陶片', traits: ['portable'], at: 'loc:south_field_n6',
    desc: '碎陶堆里还能认出一片带釉的，蓝得发暗。',
    text: '釉面下有细小的裂纹。这种釉色村里烧不出来，是从城里带回来的。' },
  { id: 'item:pine_resin', name: '一块松脂', traits: ['portable'], at: 'loc:pinewood_fallen',
    desc: '倒木的断口上凝着一块松脂，黄的，透光。',
    text: '松脂里裹着一只虫，还完整。' },
  { id: 'item:rope_end', name: '一段系过的绳头', traits: ['portable'], at: 'loc:bridge_rail',
    desc: '桥栏上拆下来的一段绳头，打了死结，结上磨得发亮。',
    text: '绳子是旧的，结却是新打的。' },
  { id: 'item:wax_stub', name: '一截蜡头', traits: ['portable'], at: 'loc:cathedral_lane',
    desc: '后巷台阶缝里抠出来的一截蜡头，很短了。',
    text: '蜡是白的，没有味道——和有香味的那种不是一个地方来的。' },
  { id: 'item:broken_bolt', name: '一支断了的弩箭', traits: ['portable', 'weapon'], at: 'loc:city_corner_se',
    desc: '角楼的墙根下躺着一支弩箭，木杆断了，铁头还留着。',
    text: '铁头上没有锈，断口是新的。有人在这儿试过箭。' },
  { id: 'item:marked_tile', name: '一块有字的碎瓦', traits: ['portable'], at: 'loc:barrow_foot',
    desc: '坡脚的碎瓦里有一块带着刻痕，不像砖窑的东西。',
    text: '刻的是半个字，笔画深。另一半在别的碎片上。' },
  { id: 'item:reed_whistle', name: '一段苇哨', traits: ['portable'], at: 'loc:swamp_float',
    desc: '浮岛的草根里塞着一段苇子，一头削了口子，是当哨子用的。',
    text: '吹得响，声音闷。吹给谁听，不知道。' },
]
let added = 0
for (const item of newItems) {
  if (known.has(item.id)) continue
  data.items.push(item)
  added++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`加了 ${added} 件东西，共 ${data.items.length} 件`)
