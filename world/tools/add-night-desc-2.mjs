import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const nights = {
  'loc:bridge_north': '桥头那块石头在夜里是湿的，踩上去滑。河在下面走，声音比白天大，因为看不见它了。',
  'loc:bridge_span_n': '桥板缝里往下看，河是一条黑的东西，从这边挪到那边。桥栏上有一处新断的口子，断茬还是白的。',
  'loc:bridge_mid': '桥心比两头冷。有什么东西在桥板底下敲——不是水，太有节奏了。',
  'loc:bridge_span_s': '南边这半段的桥板声音不一样：有一块是空的，踩上去会闷闷地响一声，然后停很久。',
  'loc:bridge_south': '南桥头有人在夜里生过火，灰还是温的，火堆边的土被坐平了一小块。',
  'loc:bridge_rail': '桥栏上系过的绳子都磨出了槽。夜里有风从下面上来，把槽里的灰吹掉一点。',
  'loc:bridge_shallows': '浅滩在夜里反着一点天光。水只到脚踝，底下的石头滑，走过去会响一串。',
  'loc:riverside_track': '沿河的路夜里只剩水声和脚下的软。河那边偶尔亮一下，像有人举着火把走一段就收了。',
  'loc:riverside_track_s': '这一段河面宽，风贴着水走。岸边的草里有什么东西动了一下，没有再动。',
  'loc:lake_north_shore': '湖面在夜里是平的，平到能看见远处的东西的倒影——可湖心那边什么也没有，倒影也不该有。',
}
let n = 0
for (const place of data.places) {
  const night = nights[place.id]
  if (!night) continue
  placed: {
    if (typeof place.desc === 'string') place.desc = { first: place.desc, night }
    else place.desc = { ...place.desc, night }
  }
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`补了 ${n} 处`)
