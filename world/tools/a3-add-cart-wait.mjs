import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_flag.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const id = 'waiting_beside_the_loaded_cart'
file.rules = file.rules.filter(rule => rule.id !== id)
file.rules.push({
  id,
  meaning: '车装好了、人还没走的时候，在他旁边站一会儿：他自己在等天亮',
  who: 'loc:village_road_north',
  when: { tick: true },
  if: [
    { fact: 'at(player, loc:village_road_north)' },
    { fact: 'at(char:leaving_man, loc:village_road_north)' },
    { fact: 'not waited_beside_the_cart(player)' }
  ],
  then: [
    {
      say: '{tell: at(player, loc:village_road_north)}',
      to: 'player',
      narration: true,
      text: '（老周把绳子又勒了一遍，往车边上退了两步，抬头看了看天，又蹲回去。）'
    },
    { now: 'waited_beside_the_cart(player)' }
  ]
})
writeFileSync('tools/story_flag.draft.json', JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('草稿：' + file.rules.length + ' 条')
