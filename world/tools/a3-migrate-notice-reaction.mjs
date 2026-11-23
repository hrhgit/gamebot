import { readFileSync, writeFileSync } from 'node:fs'
// 读反应现在由 a1 的生成器统一生成（reading → 读的那一拍）。
// 我手写的那条搬进 content/read_reactions.json，删掉手写规则，别两套并存。
const contentPath = 'content/read_reactions.json'
const file = JSON.parse(readFileSync(contentPath, 'utf8'))
if (!file.reactions.some(item => item.item === 'item:south_gate_notices')) {
  file.reactions.push({
    item: 'item:south_gate_notices',
    who: 'char:beggar',
    says: '（他往门洞那边看了一眼，没有起身。）底下那张是我贴的。（他把碗往身边挪了挪。）寻人。找一个走了三年的人。（停了停。）三年里，问过的就我一个。',
    note: '被压在最底下那张告示有了一个贴它的人。他不解释内容，只说那是他贴的、问过的就他一个。',
    when: 'reading'
  })
}
writeFileSync(contentPath, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('read_reactions 现在 ' + file.reactions.length + ' 条')
