import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/items.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const item of data.items) {
  if (item.id !== 'item:stall_table') continue
  item.text = '（你把菜叶子拨开，看清了压在底下那张纸。）税单。抬头印着银冠城的印，糊掉的那半是几个数目字，底下有一行小字：本年已纳。纸角有人用炭划了三道——像在算差多少。'
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('改成"看清"而不是"抽出"')
