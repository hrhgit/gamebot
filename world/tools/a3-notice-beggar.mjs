import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/read_reactions.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
if (!file.reactions.some(item => item.item === 'item:south_gate_notices')) {
  file.reactions.push({
    item: 'item:south_gate_notices',
    who: 'char:beggar',
    says: '（他往门洞那边看了一眼，没有起身。）底下那张是我贴的。（他把碗往身边挪了挪。）寻人。找一个走了三年的人。（停了停。）三年里，问过的就我一个。',
    note: '让被压在最底下那张告示有了一个贴它的人——他不解释内容，只说那是他贴的、问过的就他一个。第二次读告示时玩家能听到的是这个，而不是同一段字再念一遍。',
    when: 'later'
  })
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('read_reactions 现在 ' + file.reactions.length + ' 条')
