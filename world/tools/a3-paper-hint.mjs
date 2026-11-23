import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_paper_hint.json'
const file = { about: '拿着泡糊的告示去问布兰：他告诉你哪里有干纸。', rules: [] }
file.rules.push({
  id: 'the_priest_says_where_dry_paper_is',
  meaning: '手里拿着那张泡糊的告示、打量布兰：他说这儿补不了，城里教堂有干纸',
  who: 'char:old_priest',
  when: { saw: '$who: look(on=$self)' },
  if: [
    { fact: 'holder(item:village_notice, player)' },
    { fact: 'at($self, loc:chapel_altar)' },
    { fact: 'not told_where_dry_paper($self)' }
  ],
  then: [
    {
      say: '{tell: at($self, loc:chapel_altar)}',
      to: 'player',
      text: '（他看了看你手里那张泡糊的纸，没有伸手接。）这个我这儿补不了——纸一湿就散。（他把念珠绕回手上。）城里的教堂有干纸，管年志的那个修士肯给。'
    },
    { now: 'told_where_dry_paper($self)' }
  ]
})
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('写了 ' + file.rules.length + ' 条')
