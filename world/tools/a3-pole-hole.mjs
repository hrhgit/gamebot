import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_flag_echo.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const have = new Set(file.rules.map(rule => rule.id))
if (!have.has('the_hole_where_the_pole_stood')) {
  file.rules.push({
    id: 'the_hole_where_the_pole_stood',
    meaning: '杆子拔了之后，在岔口站一拍：地上留着一个填过的坑',
    who: 'loc:village_road_fork',
    when: { saw: 'player: wait(at=loc:village_road_fork)' },
    if: [
      { fact: 'the_pole_comes_down(player)' },
      { fact: 'not saw_the_hole(player)' }
    ],
    then: [
      {
        say: '{tell: at(player, loc:village_road_fork)}',
        to: 'player',
        narration: true,
        text: '（杆子原来立着的地方留着一个坑。土被回填过，比四周低一点，边上的草还没长回来。）'
      },
      { now: 'saw_the_hole(player)' }
    ]
  })
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('story_flag_echo 现在 ' + file.rules.length + ' 条')
