import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_flag.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const id = 'zhou_stopped_on_the_road_to_look_north'
file.rules = file.rules.filter(rule => rule.id !== id)
file.rules.push({
  id,
  meaning: '在官道·南段遇见他：他没在赶路，他在看往北的路（回答"他为什么停在这儿"）',
  who: 'loc:road_1',
  when: { tick: true },
  if: [
    { fact: 'at(player, loc:road_1)' },
    { fact: 'at(char:leaving_man, loc:road_1)' },
    { fact: 'not you_saw_him_stop_on_the_road(player)' }
  ],
  then: [
    {
      say: '{tell: at(player, loc:road_1)}',
      to: 'player',
      narration: true,
      text: '（老周把车停在路边，没有赶。他站在车头前面，朝北看了一会儿，又低头把缰绳在手上绕了一圈——不是要走，是在记住这条路。）'
    },
    { now: 'you_saw_him_stop_on_the_road(player)' }
  ]
})
writeFileSync('tools/story_flag.draft.json', JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('草稿：' + file.rules.length + ' 条')
