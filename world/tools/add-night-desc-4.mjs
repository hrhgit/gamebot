import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const nights = {
  'loc:lake_island': '岛上没有树，风直接从水面过来。湖底有光一闪一闪，不是星星——星星不会跟着水路走。',
  'loc:west_boundary': '界碑那面字在夜里看不清，摸得出来：刻得很深，指腹能顺着笔画走完。碑座旁边的土被坐实了一小块。',
  'loc:castle_stables': '马厩里比外面暖，味也重。槽里的草是新添的，干草堆上有一处陷下去，像刚有人靠在那儿坐过。',
  'loc:swamp_dead_tree': '枯树在夜里只剩一根竖着的黑。树底下有踩出来的路，走到这里就没了——泥是软的，脚印存不住。',
  'loc:swamp_mire': '泥塘夜里冒气，气泡破了才响一下。塘边的泥上有一圈一圈的印子，浅得看不出是脚还是手。',
}
let n = 0
for (const place of data.places) {
  const night = nights[place.id]
  if (!night) continue
  if (typeof place.desc === 'string') place.desc = { first: place.desc, night }
  else place.desc = { ...place.desc, night }
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`补了 ${n} 处`)
