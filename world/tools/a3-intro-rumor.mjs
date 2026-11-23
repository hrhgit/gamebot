import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const fork = file.places.find(place => place.id === 'loc:village_road_fork')
// 开局那一屏读的是 intro，不是这一格的 first——把刚才加在 first 上的收回去，放进 intro。
fork.desc.first = '路在这里分开：一边进广场，一边往北面的地头。你站在路口，脚底下的土还是干的——走了整整一天，第一次踩到不硌脚的土。'
const rumor = '往南那条小路边上的草被踩出一条印子，还没弹回来——有人连夜往沼泽那边去过。村里有人低声说，南边沼泽里前几夜有过灯，天亮才灭。'
if (!file.intro.includes('南边沼泽里前几夜有过灯')) {
  file.intro = file.intro.replace(
    '风里有煤味，也有河水退下去以后那种泥腥味。田埂那边有人在收麦子，可麦子发灰，站得稀稀拉拉，割下来的捆子还没你的腿高。',
    '风里有煤味，也有河水退下去以后那种泥腥味。田埂那边有人在收麦子，可麦子发灰，站得稀稀拉拉，割下来的捆子还没你的腿高。\n\n' + rumor
  )
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('传闻挪进 intro')
