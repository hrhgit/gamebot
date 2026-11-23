import { readFileSync, writeFileSync } from 'node:fs'
const path = 'story/base.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const method = file.stages.find(stage => stage.id === 'method')
if (!method) throw new Error('找不到 method 站')

// 第三个老师：大教堂的旧年志（a1 的 branch_chronicle）。不改阶段语义，只把这条路写进 ways/leads。
const way = '翻大教堂的旧年志：收获节那几页后面多出一行「王祷于静湖。归而雨」，底下有一句被人描过的边注——修士伊尔玛认得那个字。'
if (!method.ways.includes(way)) method.ways.push(way)

const lead = {
  who: 'char:cathedral_monk',
  line: '{tell: at(char:cathedral_monk, loc:cathedral)}',
  means: '大教堂里那位修士守着年志。他说先得知道王为什么睡着，才肯替你解那个字。'
}
if (!method.leads.some(item => item.who === 'char:cathedral_monk')) method.leads.push(lead)

if (!method.about.includes('char:cathedral_monk')) method.about.push('char:cathedral_monk')
if (!method.about.includes('loc:cathedral')) method.about.push('loc:cathedral')
if (!method.idle_about.includes('char:cathedral_monk')) method.idle_about.push('char:cathedral_monk')

writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
const check = JSON.parse(readFileSync(path, 'utf8'))
const again = check.stages.find(stage => stage.id === 'method')
console.log('ways: ' + again.ways.length + ' 条，leads: ' + again.leads.length + ' 条')
console.log('about: ' + again.about.join(', '))
