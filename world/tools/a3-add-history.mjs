import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
const history = {
  'loc:city_gate_east': '东门是给货开的：车从河那边上来，缴一次钱，从这里进城。后来桥断过一回，货改走船，东门就闲下来了。城墙修得比它气派，门洞却从来没有加大过。',
  'loc:bridge_span_s': '这座桥是二十一年前修的。石料从荒丘那边运来，里面混着一些更旧的石头——桥栏上有几道凿痕，不是这一代石匠的手法。',
  'loc:bridge_south': '桥头这根柱子原来是收桥税用的，绳子一拉，横杆放下。税吏撤了以后杆子没有拆，绳子换过三回。',
  'loc:city_inn': '金鹿客栈开在城门边上，做的是来往人的生意。国王睡下以后，来往的人少了，客栈没有关——掌事的人说他等的不是客人，是消息。',
  'loc:market_west': '西头的布摊最早是三家：一家染，一家织，一家卖。后来织的那家把织机卖了，摊子并成一个。现在摊上卖的还是那几种颜色。',
  'loc:chapel': '村子的礼拜堂比大教堂早。早先村里死了人，都在这里停一夜再抬走。长凳上垫草不是因为它漏雨——抬的人夜里要坐着。',
  'loc:herb_market': '药市原来在南街。一场大雨之后搬到这里来，因为南街的水排不出去，药都泡了。有人说泡过水的药便宜，也有人说药味本来就能治人，两种说法都有人信。',
  'loc:cooper': '箍桶这行当在城南扎下根，是因为水近——桶要试漏，得有水。木头从上游放下来，在这一段河湾里捞，捞木头的人比做桶的人多。',
  'loc:market_east': '东头原先卖的是新东西。后来城里人把旧东西拿出来换，越换越多，摊子就成了现在这样。摊主说他不卖旧货，他卖的是“还有人要”。'
}
const touched = []
for (const [id, text] of Object.entries(history)) {
  const place = byId.get(id)
  if (!place) throw new Error('找不到 ' + id)
  const desc = typeof place.desc === 'string' ? { first: place.desc } : { ...(place.desc ?? {}) }
  desc.history = text
  place.desc = desc
  touched.push(id)
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('补了 ' + touched.length + ' 处 history')
