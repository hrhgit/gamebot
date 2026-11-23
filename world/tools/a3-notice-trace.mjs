import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_notice_dry.json'
const file = { about: '小蒂描过那张告示：她要的是纸，说的是自己描坏过一次。', rules: [] }
file.rules.push({
  id: 'ti_says_she_tried_to_trace_it',
  meaning: '手里拿着那张泡糊的告示、打量小蒂：她说自己描过一回，描到一半纸烂了',
  who: 'char:child_ti',
  when: { saw: '$who: look(on=$self)' },
  if: [
    { fact: 'holder(item:village_notice, player)' },
    { fact: 'at($self, loc:village_road_fork)' },
    { fact: 'not told_about_tracing_it($self)' }
  ],
  then: [
    {
      say: '{tell: at($self, loc:village_road_fork)}',
      to: 'player',
      text: '（她凑过来看了看那张纸，没有伸手。）我描过一回。（她把手指头在裙子上蹭了蹭。）描到一半，纸就烂了，字也跟着走。'
    },
    { now: 'told_about_tracing_it($self)' }
  ]
})
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('写了 1 条')
