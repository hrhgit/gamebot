import { readFileSync, writeFileSync } from 'node:fs'
const file = 'behaviors/world_props.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const stall = data.traits.stall
if (!stall.menu.some(entry => entry.does === 'read_the_tax_paper')) {
  stall.menu.push({ label: '把那张纸抽出来', does: 'read_the_tax_paper', shown_when: { fact: 'at(player, loc:square_north)' } })
}
if (!data.actions.read_the_tax_paper) {
  data.actions.read_the_tax_paper = {
    meaning: '摊子底下那张盖着印的纸：抽出来才看得清，看清了就有话可说',
    needs: [],
    changes: [],
    text: '（你把那张纸抽出来，菜叶子掉在地上。）是一张税单。抬头印着银冠城的印，糊住的那半是几个数目字，底下一行小字写着交过了。（纸角有一道炭划的痕，像是谁在算差多少。）',
  }
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('ok')
