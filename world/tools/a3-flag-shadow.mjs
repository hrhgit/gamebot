import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_flag_echo.json'
const file = { about: '旗挂回去之后，岔口这一格自己的变化（不出声）。', rules: [] }
file.rules.push({
  id: 'the_flag_throws_its_shadow_on_the_fork',
  meaning: '旗挂回去之后，在岔口站一拍：旗的影子落在岔口的土上',
  who: 'loc:village_road_fork',
  when: { saw: 'player: wait(at=loc:village_road_fork)' },
  if: [
    { fact: 'hoisted_the_flag(player)' },
    { fact: 'not saw_the_flag_shadow(player)' }
  ],
  then: [
    {
      say: '{tell: at(player, loc:village_road_fork)}',
      to: 'player',
      narration: true,
      text: '（风吹过来，杆子上那面旗贴了一下杆子，又展开。影子落在岔口的土上，一下有，一下没有。）'
    },
    { now: 'saw_the_flag_shadow(player)' }
  ]
})
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('写了 1 条')
