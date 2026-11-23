import { readFileSync, writeFileSync } from 'node:fs'
// 1) 加一张税单（可携带，没有初始位置：只能从摊子底下抽出来）
const itemsFile = 'content/items.json'
const items = JSON.parse(readFileSync(itemsFile, 'utf8'))
if (!items.items.some(item => item.id === 'item:tax_paper')) {
  items.items.push({
    id: 'item:tax_paper',
    name: '一张税单',
    traits: ['portable', 'paper'],
    desc: '一张从摊子底下抽出来的税单，被菜叶子糊过一半，纸角还有谁用炭划的痕。',
    text: '抬头印着银冠城的印。糊掉的那半是几个数目字，底下有一行小字：本年已纳。炭划在数目旁边，划了三道。',
  })
}
writeFileSync(itemsFile, JSON.stringify(items, null, 2) + '\n', 'utf8')
// 2) 抽出那张纸 = 真的到了手上
const file = 'behaviors/world_props.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const action = data.actions.read_the_tax_paper
action.changes = [{ set: 'holder', of: 'item:tax_paper', to: '$actor' }]
action.text = '（你把那张纸抽出来，菜叶子掉在地上。）是一张税单。抬头印着银冠城的印，糊住的那半是几个数目字，底下一行小字写着本年已纳。（纸角有一道炭划的痕，划了三道，像是谁在算差多少。）'
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('加了一件 item:tax_paper，抽出即到手')
