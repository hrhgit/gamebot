import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const fork = file.places.find(place => place.id === 'loc:village_road_fork')
// 玩家从这儿开局就能读到：南边沼泽前几夜有灯（灯线入口的第二条路，不依赖停下来问人）。
fork.desc.first = '路在这里分开：一边进广场，一边往北面的地头。你站在路口，脚底下的土还是干的——走了整整一天，第一次踩到不硌脚的土。\n\n往南那条小路边上的草被踩出一条印子，还没弹回来。村里有人低声说，南边沼泽里前几夜有过灯，天亮才灭。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('岔口首见加了南边沼泽的传闻')
