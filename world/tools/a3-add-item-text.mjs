import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/items.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.items.map(item => [item.id, item]))
const text = {
  'item:bread': '掰开的断面上有一层细盐，是省着撒的。硬，得先用水泡。',
  'item:oar_chest': '湿绳子有一股河底的味道。箱底有两道深槽，是桨常年搁出来的。',
  'item:rusty_key': '皮绳被汗浸硬了。齿口磕掉一角，那一个角不是开锁用的。',
  'item:bowl_of_stew': '汤面上浮着一点油，碗底沉着一层糊。碗沿缺口的那一边朝外。',
  'item:wine': '塞子上的布卷过很多次，边缘起了毛。壶底一圈白霜，是酒气渗出来的。',
  'item:iron_ingot': '切口边上的颜色比中间浅。一角打过号，号已经认不出来。',
  'item:lake_water': '皮囊外面是干的，里面的水不晃——提着走，水在囊里不动。',
  'item:lock': '门上的漆和墙一个颜色，新补的。锁眼里塞着一点铁屑。',
  'item:wet_ribbon': '湿的只有中间那一段，两头是干的。绣字用的线比底子粗。',
  'item:cave_pot': '布塞里夹着草屑。罐身有一圈被手摸出来的亮——它被抱着走过路。',
  'item:empty_barrel': '敲上去是闷响，木头厚。桶塞上有牙印。',
  'item:sealed_door': '钉子钉在门框和门板之间，钉法不是木匠的手，是生手。塞门缝的布是从一件衣服上撕的。',
  'item:iron_band': '裂口两边对得上，是从里面撑开的。铁箍内侧有木头压出来的痕。',
  'item:market_cage': '笼底那层草下面铺着一块布，布上有几根黄毛。笼门的搭扣是坏的。',
  'item:ferry_boat': '船底积的水里混着河泥，泥沉在最下面。船板上补过一块，钉子是新的。'
}
const touched = []
for (const [id, line] of Object.entries(text)) {
  const item = byId.get(id)
  if (!item) throw new Error('找不到 ' + id)
  item.text = line
  touched.push(id)
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
const check = JSON.parse(readFileSync(path, 'utf8'))
console.log('补了 ' + touched.length + ' 件；没有 text 的还有：' + (check.items.filter(i => !i.text).map(i => i.id).join(', ') || '无'))
