import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_notices.json'
const file = { about: '南门那三张告示：读完之后，坐在门边的那个人开口。', rules: [] }
file.rules.push({
  id: 'the_beggar_says_he_pasted_it',
  meaning: '读南门告示的时候那个讨饭的就在旁边：他说最底下那张是他贴的',
  who: 'char:beggar',
  when: { saw: 'player: read(on=item:south_gate_notices)' },
  if: [
    { fact: 'at($self, loc:city_gate_south)' },
    { fact: 'not told_about_the_notice($self)' }
  ],
  then: [
    {
      say: '{tell: at($self, loc:city_gate_south)}',
      to: 'player',
      text: '（他往门洞那边看了一眼，没有起身。）底下那张是我贴的。（他把碗往身边挪了挪。）寻人。找一个走了三年的人。（停了停。）三年里，问过的就我一个。'
    },
    { now: 'told_about_the_notice($self)' }
  ]
})
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('写了 1 条')
