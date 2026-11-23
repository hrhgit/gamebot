import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/story_flag.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const id = 'flag_ti_asks_you_not_to_tell_her_mother'
if (!data.rules.some(rule => rule.id === id)) {
  data.rules.push({
    id,
    meaning: '旗挂回去之后，小蒂又说了一句：她怕她娘知道她抬头看过',
    who: 'char:child_ti',
    when: { saw: '$who: look(on=$self)' },
    if: [
      { fact: 'at($self, loc:village_road_fork)' },
      { fact: 'told_flag_relief($self)' },
      { fact: 'not told_flag_her_mother($self)' },
    ],
    then: [
      { say: '{tell: fears($self, char:innkeeper)}', to: 'player', text: '（她跟了两步，又停下。）你别跟我娘说我看过旗。（她低头踢土。）她说看的人会被记住。（停了停）被记住会怎么样？' },
      { now: 'told_flag_her_mother($self)' },
    ],
  })
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`${data.rules.length} 条`)
