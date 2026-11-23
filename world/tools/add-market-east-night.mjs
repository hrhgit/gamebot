import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const night = '摊子都收了，地上留着压平的席印，还有一圈圈秤砣砸出来的坑。靠墙有一盏灯没吹，灯底下的地是干的；那张席子上压出一个坐了很久的印子——今天有人在这儿等到很晚。'
let n = 0
for (const place of data.places) {
  if (place.id !== 'loc:market_east') continue
  if (typeof place.desc === 'string') place.desc = { first: place.desc, night }
  else place.desc = { ...place.desc, night }
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`补了 ${n} 处`)
