import { readFileSync, writeFileSync } from 'node:fs'
// 摊子上的菜单项在引擎里出不来（open:item 那一屏没有做菜单位），
// 所以改走已经通的路：那一格的"再看一眼"（text）把纸上的字读给你听。
const itemFile = 'content/items.json'
const items = JSON.parse(readFileSync(itemFile, 'utf8'))
for (const item of items.items) {
  if (item.id === 'item:stall_table') {
    item.text = '（你把那张纸从筐底抽出来。）税单。抬头印着银冠城的印，糊掉的那半是几个数目字，底下有一行小字：本年已纳。纸角有人用炭划了三道——像在算差多少。'
  }
  if (item.id === 'item:tax_paper') {
    item.holder = 'item:stall_table'
  }
}
writeFileSync(itemFile, JSON.stringify(items, null, 2) + '\n', 'utf8')
const file = 'behaviors/world_props.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
data.traits.stall.menu = data.traits.stall.menu.filter(entry => entry.does !== 'read_the_tax_paper')
delete data.actions.read_the_tax_paper
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('菜单项撤掉，纸上的字写进摊子的"再看一眼"')
