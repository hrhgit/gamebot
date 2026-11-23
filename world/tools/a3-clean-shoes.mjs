import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_flag.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const id = 'the_gate_guard_remembers_the_man_with_clean_shoes'
file.rules = file.rules.filter(rule => rule.id !== id)
file.rules.push({
  id,
  meaning: '南门的守卫记得那个鞋上没泥的人（恩德那句"走两步就看出来了"在城门口有确证）',
  who: 'char:gate_guard',
  when: { saw: '$who: look(on=$self)' },
  if: [
    { fact: 'at($self, loc:city_gate_south)' },
    { fact: 'the_man_asked_to_pull_the_pole(player)' },
    { fact: 'not told_about_the_clean_shoes($self)' }
  ],
  then: [
    {
      say: '{tell: at($self, loc:city_gate_south)}',
      to: 'player',
      text: '（他往城外指了一下。）前两天有个人从北边来，鞋上没泥，拿了张纸问路口怎么走。（他把枪换了个肩。）我给他指了。'
    },
    { now: 'told_about_the_clean_shoes($self)' }
  ]
})
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('story_flag 现在 ' + file.rules.length + ' 条')
