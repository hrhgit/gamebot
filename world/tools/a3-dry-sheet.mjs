import { readFileSync, writeFileSync } from 'node:fs'
// 1) 撤掉小蒂那句：两位读者都说它在教玩家"描下来"，又是提示。
const rulesPath = 'rules/story_notice_dry.json'
writeFileSync(rulesPath, JSON.stringify({ about: '（空：小蒂那句被读者判定为提示，删了）', rules: [] }, null, 2) + '\n', 'utf8')

// 2) 干纸自己出现在村里：不放话，放东西。玩家在礼拜堂会看见它。
const itemsPath = 'content/items.json'
const items = JSON.parse(readFileSync(itemsPath, 'utf8'))
if (!items.items.some(item => item.id === 'item:dry_sheet')) {
  items.items.push({
    id: 'item:dry_sheet',
    name: '一张干纸',
    traits: ['portable'],
    at: 'loc:chapel',
    desc: '一张裁好的纸，压在小礼拜堂长凳的草垫下面。边上压出一道折痕，是压了很久的。',
    text: '纸面是干净的，只有一角沾过水，起了皱。裁边不齐，是用刀比着尺子划的。'
  })
}
writeFileSync(itemsPath, JSON.stringify(items, null, 2) + '\n', 'utf8')
console.log('小蒂那句撤了；礼拜堂多了一张干纸')
