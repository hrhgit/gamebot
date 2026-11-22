// 一次性的：给重名的格子起能认出来的名字。
// 为什么：南野 13 格全叫「南野」，玩家走三格只看同一个地名，认不出哪边走过；
// 出口列表里也全是「南野」。名字是玩家唯一带着走的东西，它必须能区分。
//
// 只改 `"id": "loc:x"` 那一条下面的 `"name"`，字符串级替换，不重排文件、不改格式。
import { readFileSync, writeFileSync } from 'node:fs'

const file = 'content/places.json'
const renames = {
  'loc:south_field_west': '南野·地埂',
  'loc:south_field_n1': '南野·新犁',
  'loc:south_field_n2': '南野·浅沟',
  'loc:south_field_n3': '南野·草帽',
  'loc:south_field_n4': '南野·矮坡',
  'loc:south_field_n5': '南野·草垛',
  'loc:south_field_n6': '南野·碎陶',
  'loc:south_field_s1': '南野·飞鸟',
  'loc:south_field_s2': '南野·车辙',
  'loc:south_field_s3': '南野·断桩',
  'loc:south_field_s4': '南野·绿草',
  'loc:south_field_s5': '南野·草响',
  'loc:south_field_s6': '南野·白沙',
  'loc:village_road': '村道·中段',
  'loc:village_road_south': '村道·南头',
  'loc:village_road_mid': '村道·东头',
  'loc:road_1': '官道·南段',
  'loc:road_2': '官道·北段',
  'loc:pinewood_1': '黑松林·北',
  'loc:pinewood_2': '黑松林·东',
  'loc:west_field_north': '西野·北头',
  'loc:west_field': '西野',
}

let text = readFileSync(file, 'utf8')
const done = []
for (const [id, name] of Object.entries(renames)) {
  const at = text.indexOf(`"id": "${id}",`)
  if (at < 0) {
    console.log(`✗ 找不到 ${id}`)
    continue
  }
  // 这一条里的第一个 name 就是这个格子的名字（id / area / x / y 都在它前面）。
  const start = text.indexOf('"name":', at)
  const end = text.indexOf('\n', start)
  const line = text.slice(start, end)
  const current = /"name":\s*"([^"]*)"/.exec(line)?.[1]
  if (current === undefined) {
    console.log(`✗ ${id} 的 name 读不出来`)
    continue
  }
  text = text.slice(0, start) + line.replace(/("name":\s*")[^"]*(")/, `$1${name}$2`) + text.slice(end)
  done.push(`${current} → ${name}`)
}
writeFileSync(file, text, 'utf8')
console.log(`改了 ${done.length} 处：`)
for (const line of done) console.log('  ' + line)
