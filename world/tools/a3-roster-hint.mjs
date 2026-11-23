import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_roster_hint.json'
let file
try { file = JSON.parse(readFileSync(path, 'utf8')) } catch { file = { about: '洛德给的那一页：林子里的猎人知道该往哪看。', rules: [] } }
const id = 'hunter_points_at_the_hollow'
file.rules = file.rules.filter(rule => rule.id !== id)
file.rules.push({
  id,
  meaning: '手里拿着洛德给的那一页、打量林子里的猎人：他告诉你该往哪看，不告诉你那人是谁',
  who: 'char:hunter',
  when: { saw: '$who: look(on=$self)' },
  if: [
    { fact: 'holder(item:roster_page, player)' },
    { fact: 'at($self, loc:pinewood_camp)' },
    { fact: 'not told_where_to_look_for_him($self)' }
  ],
  then: [
    {
      say: '{tell: at($self, loc:pinewood_camp)}',
      to: 'player',
      text: '（他看了一眼你手里那张纸，没有伸手。）北坡底下有个洼地，石壁上刻着字。那边有火，可很少有烟。（他把弓往肩上挪了挪。）林子里的人不点火，是怕人找。'
    },
    { now: 'told_where_to_look_for_him($self)' }
  ]
})
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('写了 ' + file.rules.length + ' 条')
