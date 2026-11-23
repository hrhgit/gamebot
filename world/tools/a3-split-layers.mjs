import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/people.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.characters.map(person => [person.id, person]))
// a1 把 47 条 hands_（"他此刻在做什么"）锁成一次。那我的 text 就不能再写"同一个动作/同一件东西"——
// 两层要分开：hands_ 是手上的活，text 是身上的痕、身边的东西。
const fixes = {
  'char:old_priest': '鞋底磨得只剩一层，走路的时候脚尖先落地。',
  'char:steward': '指腹有一块磨出来的硬皮。鞋跟外侧磨得厉害，站着的时候重心偏在一只脚上。',
  'char:royal_healer': '袖口有一小片药渍是新的，另几片干成了硬壳。',
  'char:cooper': '围裙带子是麻绳系的，打了三个结，结头都朝外。',
  'char:herb_woman': '脖子上那把干草扎得很紧，草梗朝下。筐边挂着一只小秤，秤盘是铜的，缺了一角。',
  'char:iron_monger': '靴子堆里缺的都是右脚。他脚上那只靴子的后跟补过，补的皮比靴子新。',
  'char:king_courier': '斗篷下摆有一处被泥溅过，已经干了。他站着的时候两只手都在斗篷里面。',
  'char:noble': '袖口起的球在手腕内侧。腰带扣松了一格，没有人替他收。',
  'char:lost_traveler': '裤脚上的泥干成了壳。他裤腰上挂着一根断绳，绳头是烧过的。',
  'char:waiting_woman': '鞋尖是走路磨的，不是踢的。衣襟上别着一根针，针上穿着线。'
}
for (const [id, line] of Object.entries(fixes)) {
  const person = byId.get(id)
  if (!person) throw new Error('找不到 ' + id)
  person.text = line
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('把 ' + Object.keys(fixes).length + ' 条 text 挪开，不再和 hands_ 撞同一个动作')
