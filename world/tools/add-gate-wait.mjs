import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const place of data.places) {
  if (place.id !== 'loc:city_gate_south') continue
  place.wait = [
    '（他往门边挪了挪，给你让出半个位置。）"打个比方说吧。城里的人讲城里的事，城门外的人讲城外的事。你要听真话，得两边都站过。"',
    '（他看着门洞外面。）"我在这儿坐了两年，见的人比城里谁都多。走进去的人急，走出来的人不回头——这中间总有原因。"',
    '（门楼底下的灯被风吹得歪了一下。）"你要是真想知道，就别只在门口站着。进去，再出来。回来时我还在这儿。"',
  ]
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('南门加了三句 wait，第一句就是他要说的')
