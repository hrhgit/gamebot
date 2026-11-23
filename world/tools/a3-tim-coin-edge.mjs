import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_coins.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const id = 'tim_turns_the_coin_over'
file.rules = file.rules.filter(rule => rule.id !== id)
file.rules.push({
  id,
  meaning: '捞过池里的铜板、又给过提姆一枚：他把铜板翻过来，看见磨圆的边',
  who: 'char:city_child',
  when: { saw: '$who: look(on=$self)' },
  if: [
    { fact: 'at($self, loc:city_fountain)' },
    { fact: 'you_took_a_coin(player)' },
    { fact: 'you_gave_tim_a_coin(player)' },
    { fact: 'not told_about_the_worn_edge($self)' }
  ],
  then: [
    {
      say: '{tell: at($self, loc:city_fountain)}',
      to: 'player',
      text: '（他把铜板翻过来看了看。）这枚边上磨圆了。（他抬眼看你。）水里的？……（他没有把铜板还给你，也没有走开。）'
    },
    { now: 'told_about_the_worn_edge($self)' }
  ]
})
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('story_coins 现在 ' + file.rules.length + ' 条')
