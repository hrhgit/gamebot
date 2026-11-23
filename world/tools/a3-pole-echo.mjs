import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_flag.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const id = 'cooper_says_the_man_never_came_back'
file.rules = file.rules.filter(rule => rule.id !== id)
file.rules.push({
  id,
  meaning: '杆子顶住之后，恩德说那人没再来——也可能来过，没进村',
  who: 'char:cooper',
  when: { saw: '$who: look(on=$self)' },
  if: [
    { fact: 'at($self, loc:cooper)' },
    { fact: 'the_pole_stays_up(player)' },
    { fact: 'not told_the_man_never_came($self)' }
  ],
  then: [
    {
      say: '{tell: at($self, loc:cooper)}',
      to: 'player',
      text: '（他手里的活没停。）他没来。（停了一下。）也可能来过，没进村——那人的鞋太干净，走两步就看出来了。'
    },
    { now: 'told_the_man_never_came($self)' }
  ]
})
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('story_flag 现在 ' + file.rules.length + ' 条')
